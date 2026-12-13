require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const Ride = require('../models/Ride');
const Booking = require('../models/Booking');
const WalletTxn = require('../models/WalletTxn');
const Network = require('../models/Network');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const DemandSignal = require('../models/DemandSignal');
const Incident = require('../models/Incident');
const Disruption = require('../models/Disruption');
const Journey = require('../models/Journey');
const TripShare = require('../models/TripShare');
const Setting = require('../models/Setting');
const SavedRoute = require('../models/SavedRoute');

const DEMO_IDS = Object.freeze({
  admin: '65f000000000000000000001',
  driver: '65f000000000000000000002',
  passenger: '65f000000000000000000003',
  secondDriver: '65f000000000000000000004',
  network: '65f000000000000000000010',
  scheduledRide: '65f000000000000000000020',
  activeRide: '65f000000000000000000021',
  completedRide: '65f000000000000000000022',
  cancelledRide: '65f000000000000000000023',
  scheduledBooking: '65f000000000000000000030',
  journeyBooking: '65f000000000000000000031',
  completedBooking: '65f000000000000000000032',
  cancelledBooking: '65f000000000000000000033',
  journey: '65f000000000000000000040',
  incident: '65f000000000000000000050',
  disruption: '65f000000000000000000051',
  demand: '65f000000000000000000052',
  message: '65f000000000000000000053',
  notification: '65f000000000000000000054',
  walletTopup: '65f000000000000000000060',
  walletHold: '65f000000000000000000061',
  walletEarning: '65f000000000000000000062',
  walletFee: '65f000000000000000000063',
  savedRoute: '65f000000000000000000070'
});

function assertSafeTarget(nodeEnv, mongoUri, isVercel = false) {
  if (nodeEnv === 'production' || isVercel) {
    throw new Error('Demo seeding is disabled in production and Vercel environments.');
  }
  if (typeof mongoUri !== 'string' || !mongoUri.startsWith('mongodb://')) {
    throw new Error('Demo seeding only accepts a local mongodb:// connection.');
  }
  let hostname;
  try {
    hostname = new URL(mongoUri).hostname.replace(/^\[|\]$/g, '').toLowerCase();
  } catch (err) {
    throw new Error('MONGO_URI must be a valid local MongoDB URI.');
  }
  if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) {
    throw new Error('Demo seeding is restricted to localhost, 127.0.0.1, or ::1.');
  }
}

const objectId = key => new mongoose.Types.ObjectId(DEMO_IDS[key]);
const stringId = key => DEMO_IDS[key];
const upsert = (Model, id, fields) => Model.updateOne(
  { _id: objectId(id) },
  { $set: fields },
  { upsert: true, runValidators: true }
);

function relativeDate(days, time = '09:00') {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return { date: `${year}-${month}-${day}`, time };
}

async function seedDemoData() {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  const tomorrow = relativeDate(1);
  const activeDeparture = relativeDate(0, '08:30');
  const completedDeparture = relativeDate(-2, '17:00');
  const cancelledDeparture = relativeDate(0, '18:00');
  const adminPassword = await bcrypt.hash('UrbanRideDemo!2026', 12);
  const userPassword = await bcrypt.hash('DemoRide!2026', 12);

  await Promise.all([
    upsert(User, 'admin', { name: 'Demo Administrator', email: 'admin@demo.example', role: 'admin', password: adminPassword, walletBalance: 0 }),
    upsert(User, 'driver', {
      name: 'Aarav Demo', email: 'aarav@demo.example', role: 'user', password: userPassword, walletBalance: 80,
      car: { m: 'Honda City · KA01DEMO01', st: 'approved', type: 'car', make: 'Honda', model: 'City', reg: 'KA01DEMO01', year: 2022, maintenance: 'active', verifiedAt: yesterday, verifiedUntil: new Date(now.getTime() + 365 * 86400000) }
    }),
    upsert(User, 'passenger', { name: 'Mira Demo', email: 'mira@demo.example', role: 'user', password: userPassword, walletBalance: 1840 }),
    upsert(User, 'secondDriver', {
      name: 'Riya Demo', email: 'riya@demo.example', role: 'user', password: userPassword, walletBalance: 0,
      car: { m: 'Ather 450X · KA01DEMO02', st: 'approved', type: 'scooter', make: 'Ather', model: '450X', reg: 'KA01DEMO02', year: 2023, maintenance: 'active', verifiedAt: yesterday, verifiedUntil: new Date(now.getTime() + 365 * 86400000) }
    })
  ]);

  await upsert(Network, 'network', {
    name: 'UrbanRide Demo Commuters', kind: 'company', domain: 'demo.example', inviteCode: 'DEMO2026',
    description: 'Synthetic private network for demonstrating verified-member rides.',
    createdBy: stringId('admin'), active: true,
    members: ['driver', 'passenger', 'secondDriver'].map(key => ({
      uid: stringId(key), name: key === 'driver' ? 'Aarav Demo' : key === 'passenger' ? 'Mira Demo' : 'Riya Demo',
      orgEmail: `${key}@demo.example`, idNumber: `DEMO-${key.toUpperCase()}`,
      status: 'verified', method: 'manual', domainMatch: true, codeValid: true, joinedAt: yesterday, decidedAt: yesterday
    }))
  });

  await Promise.all([
    upsert(Ride, 'scheduledRide', {
      own: stringId('driver'), drv: 'Aarav Demo', veh: 'Honda City · KA01DEMO01', vtype: 'car',
      path: ['ec', 'hsr', 'kor'], time: tomorrow.time, date: tomorrow.date, cap: 3, seats: 2, rate: 8,
      status: 'scheduled', prog: 0, pf: ['ac'], note: 'Meet near the Electronic City metro entrance.',
      networkId: null, createdAt: yesterday
    }),
    upsert(Ride, 'activeRide', {
      own: stringId('secondDriver'), drv: 'Riya Demo', veh: 'Ather 450X · KA01DEMO02', vtype: 'scooter',
      path: ['kor', 'ind', 'mar', 'wf'], time: activeDeparture.time, date: activeDeparture.date, cap: 1, seats: 0, rate: 6,
      status: 'active', prog: 0.45, startedAt: new Date(now.getTime() - 20 * 60000), estimatedDurationMinutes: 45,
      networkId: stringId('network'), createdAt: yesterday
    }),
    upsert(Ride, 'completedRide', {
      own: stringId('driver'), drv: 'Aarav Demo', veh: 'Honda City · KA01DEMO01', vtype: 'car',
      path: ['hsr', 'kor', 'mg'], time: completedDeparture.time, date: completedDeparture.date, cap: 3, seats: 2, rate: 8,
      status: 'completed', prog: 1, startedAt: yesterday, completedAt: now, estimatedDurationMinutes: 35,
      networkId: null, createdAt: yesterday
    }),
    upsert(Ride, 'cancelledRide', {
      own: stringId('secondDriver'), drv: 'Riya Demo', veh: 'Ather 450X · KA01DEMO02', vtype: 'scooter',
      path: ['hsr', 'mar', 'wf'], time: cancelledDeparture.time, date: cancelledDeparture.date, cap: 1, seats: 1, rate: 5,
      status: 'cancelled', cancelledAt: now, cancelledAfterBookings: true, networkId: null, createdAt: yesterday
    })
  ]);

  await Promise.all([
    upsert(Booking, 'scheduledBooking', {
      rid: stringId('scheduledRide'), pid: stringId('passenger'), pn: 'Mira Demo', f: 'ec', t: 'kor',
      seats: 1, fare: 120, fee: 0, st: 'confirmed', paymentMode: 'start', paymentState: 'none', createdAt: yesterday
    }),
    upsert(Booking, 'journeyBooking', {
      rid: stringId('activeRide'), pid: stringId('passenger'), pn: 'Mira Demo', f: 'kor', t: 'wf',
      seats: 1, fare: 160, fee: 0, st: 'confirmed', journeyId: stringId('journey'), legIndex: 1,
      paymentMode: 'start', paymentState: 'held', paidAmount: 160, createdAt: yesterday
    }),
    upsert(Booking, 'completedBooking', {
      rid: stringId('completedRide'), pid: stringId('passenger'), pn: 'Mira Demo', f: 'hsr', t: 'mg',
      seats: 1, fare: 80, fee: 0, st: 'confirmed', paymentMode: 'start', paymentState: 'settled',
      paidAmount: 80, tripCompletedAt: now, createdAt: yesterday
    }),
    upsert(Booking, 'cancelledBooking', {
      rid: stringId('cancelledRide'), pid: stringId('passenger'), pn: 'Mira Demo', f: 'hsr', t: 'wf',
      seats: 1, fare: 90, fee: 0, st: 'ride-cancelled', paymentMode: 'start', paymentState: 'refunded',
      paidAmount: 90, cancelledAt: now, createdAt: yesterday
    })
  ]);

  await upsert(Journey, 'journey', {
    uid: stringId('passenger'), from: 'ec', to: 'wf', seats: 1,
    legs: [
      { bookingId: stringId('scheduledBooking'), rideId: stringId('scheduledRide'), f: 'ec', t: 'kor', vtype: 'car', fare: 120, fee: 0, waitMinutes: 15 },
      { bookingId: stringId('journeyBooking'), rideId: stringId('activeRide'), f: 'kor', t: 'wf', vtype: 'scooter', fare: 160, fee: 0, waitMinutes: 0 }
    ],
    dna: { label: 'Demo multi-vehicle commute' }, createdAt: yesterday
  });

  await Promise.all([
    upsert(WalletTxn, 'walletTopup', { uid: stringId('passenger'), type: 'topup', amount: 2000, balanceAfter: 2000, note: 'Demo wallet top-up', createdAt: yesterday }),
    upsert(WalletTxn, 'walletHold', { uid: stringId('passenger'), type: 'ride_hold', amount: -160, balanceAfter: 1840, rideId: stringId('activeRide'), bookingId: stringId('journeyBooking'), journeyId: stringId('journey'), note: 'Held for active demo ride', createdAt: now }),
    upsert(WalletTxn, 'walletEarning', { uid: stringId('driver'), type: 'earning', amount: 80, balanceAfter: 1280, rideId: stringId('completedRide'), bookingId: stringId('completedBooking'), note: 'Demo completed ride earning', createdAt: now }),
    upsert(WalletTxn, 'walletFee', { uid: 'platform', type: 'platform_fee', amount: 5, rideId: stringId('completedRide'), bookingId: stringId('completedBooking'), note: 'Demo platform fee', createdAt: now })
  ]);

  await Promise.all([
    upsert(Message, 'message', {
      rid: stringId('scheduledRide'), uid: stringId('passenger'), n: 'Mira Demo',
      t: 'I will meet you by the metro entrance. Thank you!', tm: now.toISOString(), createdAt: now
    }),
    upsert(Notification, 'notification', {
      uid: stringId('passenger'), t: 'Your demo ride is confirmed. Open My bookings for details.',
      from: 'Aarav Demo', go: 'bookings', read: false, createdAt: now
    }),
    upsert(DemandSignal, 'demand', {
      uid: stringId('passenger'), f: 'ec', t: 'wf', hour: 8, vtype: 'all', seats: 1, results: 2, createdAt: now
    }),
    upsert(Incident, 'incident', {
      uid: stringId('passenger'), by: 'Mira Demo', rideId: stringId('completedRide'),
      rideRoute: 'HSR Layout → MG Road', type: 'vehicle', details: 'Demo-only sample report for the admin incident workflow.',
      location: 'Koramangala, Bengaluru', status: 'resolved', resolution: 'user-safe',
      resolutionNote: 'Resolved as a demonstration record.', resolvedBy: stringId('admin'), resolvedAt: now, createdAt: yesterday
    }),
    upsert(Disruption, 'disruption', {
      a: 'kor', b: 'ind', kind: 'traffic', reason: 'Demo traffic advisory near the central corridor.',
      source: 'admin', active: true, createdBy: stringId('admin'),
      impactedBookings: [{ bookingId: stringId('journeyBooking'), uid: stringId('passenger'), rideId: stringId('activeRide') }],
      createdAt: now, resolvedAt: null
    }),
    TripShare.updateOne({ token: 'd3m0' + 'a'.repeat(32) }, { $set: {
      token: 'd3m0' + 'a'.repeat(32), uid: stringId('passenger'), sharedBy: 'Mira Demo',
      rideId: stringId('scheduledRide'), bookingId: stringId('scheduledBooking'), journeyId: '',
      contactName: 'Demo Contact', contactPhone: '+910000000000', revoked: false,
      expiresAt: new Date(now.getTime() + 7 * 86400000), views: 3, lastViewedAt: now, createdAt: now
    } }, { upsert: true }),
    upsert(SavedRoute, 'savedRoute', {
      uid: stringId('passenger'), name: 'Home to office', from: 'ec', to: 'kor', vtype: 'car',
      createdAt: now, updatedAt: now
    }),
    Setting.findByIdAndUpdate('wallet', { $set: { value: { mode: 'start' } } }, { upsert: true, new: true })
  ]);

  return {
    users: 4, rides: 4, bookings: 4, walletTransactions: 4, networks: 1, messages: 1,
    notifications: 1, demandSignals: 1, incidents: 1, disruptions: 1, journeys: 1,
    tripShares: 1, savedRoutes: 1, settings: 1
  };
}

async function main() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/urbanride_demo';
  assertSafeTarget(process.env.NODE_ENV, mongoUri, process.env.VERCEL === '1');
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  try {
    const seeded = await seedDemoData();
    console.log('Synthetic UrbanRide demo data is ready:', JSON.stringify(seeded));
    console.log('Demo admin: admin@demo.example / UrbanRideDemo!2026');
    console.log('Demo user: mira@demo.example / DemoRide!2026');
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error('Demo seed failed:', err.message);
    process.exitCode = 1;
  });
}

module.exports = { assertSafeTarget, seedDemoData };
