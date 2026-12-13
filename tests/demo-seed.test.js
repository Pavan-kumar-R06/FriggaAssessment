const request = require('supertest');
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
const { startApp, stopApp } = require('./helpers');
const { assertSafeTarget, seedDemoData } = require('../scripts/seed-demo');

let app;
beforeAll(async () => {
  app = await startApp();
  await request(app).get('/api/status');
});
afterAll(stopApp);

describe('local-only demo data seeder', () => {
  it('refuses production, Vercel, and hosted MongoDB targets', () => {
    expect(() => assertSafeTarget('production', 'mongodb://127.0.0.1:27017/demo')).toThrow(/disabled/i);
    expect(() => assertSafeTarget('development', 'mongodb://127.0.0.1:27017/demo', true)).toThrow(/disabled/i);
    expect(() => assertSafeTarget('development', 'mongodb+srv://cluster.example.com/demo')).toThrow(/local/i);
    expect(() => assertSafeTarget('development', 'mongodb://db.example.com:27017/demo')).toThrow(/restricted/i);
    expect(() => assertSafeTarget('test', 'mongodb://127.0.0.1:27017/demo')).not.toThrow();
  });

  it('seeds connected synthetic records idempotently across every model', async () => {
    await expect(seedDemoData()).resolves.toMatchObject({ users: 4, rides: 4, bookings: 4 });
    await expect(seedDemoData()).resolves.toMatchObject({ users: 4, rides: 4, bookings: 4 });

    const counts = await Promise.all([
      User.countDocuments({ email: /@demo\.example$/ }),
      Ride.countDocuments({ own: { $in: ['65f000000000000000000002', '65f000000000000000000004'] } }),
      Booking.countDocuments({ pid: '65f000000000000000000003' }),
      WalletTxn.countDocuments({ uid: '65f000000000000000000003' }),
      Network.countDocuments({ name: 'UrbanRide Demo Commuters' }),
      Message.countDocuments({ n: 'Mira Demo' }),
      Notification.countDocuments({ from: 'Aarav Demo' }),
      DemandSignal.countDocuments({ uid: '65f000000000000000000003' }),
      Incident.countDocuments({ by: 'Mira Demo' }),
      Disruption.countDocuments({ reason: 'Demo traffic advisory near the central corridor.' }),
      Journey.countDocuments({ uid: '65f000000000000000000003' }),
      TripShare.countDocuments({ token: 'd3m0' + 'a'.repeat(32) }),
      Setting.countDocuments({ _id: 'wallet' }),
      SavedRoute.countDocuments({ uid: '65f000000000000000000003' })
    ]);
    expect(counts).toEqual([4, 4, 4, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });
});
