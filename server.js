require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const http = require('http');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

const User = require('./models/User');
const Ride = require('./models/Ride');
const Booking = require('./models/Booking');
const Message = require('./models/Message');
const { attachChatSocket } = require('./services/chat-socket');
const { apiNotFound, errorHandler } = require('./middleware/error-handler');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || (process.env.NODE_ENV === 'production' ? '' : 'mongodb://127.0.0.1:27017/urbanride');

// Behind Vercel / a reverse proxy the real client IP is in X-Forwarded-For (needed by the rate limiter).
app.set('trust proxy', 1);
// The CSP is off because the SPA uses inline styles; the other helmet protections stay on.
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: [
    
    'https://frigga-assessment-fkml.vercel.app'
  ]
}));
app.use(express.json({ limit: '100kb' }));

// Slow down password guessing and account spam.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' }
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
const DIST = path.join(__dirname, 'client', 'dist');

async function migratePlaintextPasswords() {
  const legacyUsers = await User.find({ password: { $not: /^\$2[aby]\$/ } }).select('+password');
  for (const user of legacyUsers) {
    user.password = await bcrypt.hash(user.password, 12);
    await user.save();
  }
}

async function removeLegacyDemoData() {
  const migrations = mongoose.connection.collection('urbanride_migrations');
  const migrationId = 'remove-seeded-demo-accounts-v1';
  if (await migrations.findOne({ _id: migrationId })) return;

  const demoUsers = await User.find({ email: { $in: [
    'aarav@demo.com',
    'riya@demo.com',
    'meera@demo.com',
    'admin@urbanmobility.com'
  ] } }).select('_id').lean();
  const userIds = demoUsers.map(user => String(user._id));
  const ownedRides = await Ride.find({ own: { $in: userIds } }).select('_id').lean();
  const rideIds = ownedRides.map(ride => String(ride._id));

  await Promise.all([
    Ride.deleteMany({ _id: { $in: rideIds } }),
    Booking.deleteMany({ $or: [{ pid: { $in: userIds } }, { rid: { $in: rideIds } }] }),
    Message.deleteMany({ rid: { $in: rideIds } }),
    User.deleteMany({ _id: { $in: userIds } })
  ]);
  try {
    await migrations.insertOne({ _id: migrationId, completedAt: new Date() });
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
}

async function ensureConfiguredAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email && !password) return;
  if (!email || password.length < 12) {
    throw new Error('Configure both ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.');
  }
  if (await User.exists({ email })) return;
  await User.create({
    name: (process.env.ADMIN_NAME || 'Platform Administrator').trim(),
    email,
    password: await bcrypt.hash(password, 12),
    role: 'admin'
  });
}

let connectionPromise;

async function connectToDatabase() {
  if (!MONGO_URI) throw new Error('MONGO_URI must be configured in the production environment.');
  if (mongoose.connection.readyState === 1) return;
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 })
      .then(async () => {
        console.log('Data store connected.');
        await removeLegacyDemoData();
        await ensureConfiguredAdmin();
        await migratePlaintextPasswords();
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }
  return connectionPromise;
}

// API routes
app.use('/api', async (req, res, next) => {
  try {
    await connectToDatabase();
    next();
  } catch (err) {
    console.error('Data store connection error:', err.message);
    res.status(503).json({ error: 'Database unavailable.' });
  }
});
app.use('/api', require('./routes'));
app.use('/api', apiNotFound); // unknown API paths get a JSON 404, not the React page

// Serve the React frontend (built into client/dist by `npm run build`)
// if (fs.existsSync(DIST)) app.use(express.static(DIST));
// app.get('*', (req, res) => {
//   const index = path.join(DIST, 'index.html');
//   if (!fs.existsSync(index)) {
//     return res.status(503).send('UrbanRide frontend has not been built yet. Run "npm run build" (or "npm run dev:client" for development).');
//   }
//   res.sendFile(index);
// });



// Serve React frontend only during local development.
// Frontend is deployed separately on Vercel.
if (process.env.VERCEL !== '1') {
  if (fs.existsSync(DIST)) {
    app.use(express.static(DIST));
  }

  app.get('*', (req, res) => {
    const index = path.join(DIST, 'index.html');

    if (!fs.existsSync(index)) {
      return res.status(503).send(
        'UrbanRide frontend has not been built yet.'
      );
    }

    res.sendFile(index);
  });
}


app.use(errorHandler); // must be the last middleware

if (require.main === module) {
  // A plain http server is needed so WebSockets can share the same port as the API.
  const server = http.createServer(app);
  attachChatSocket(server, { ensureDb: connectToDatabase });
  server.listen(PORT, () => {
    console.log(`UrbanRide server running at http://localhost:${PORT} (WebSocket chat at /ws)`);
  });
  connectToDatabase().catch((err) => {
    console.error('Data store connection error:', err.message);
  });
}

module.exports = app;
