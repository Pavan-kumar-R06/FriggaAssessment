const request = require('supertest');
const Booking = require('../models/Booking');
const Ride = require('../models/Ride');
const { startApp, stopApp, registerUser, loginAdmin } = require('./helpers');
const { km } = require('../services/city-graph');

let app;
let admin;
beforeAll(async () => {
  app = await startApp();
  admin = await loginAdmin(app);
});
afterAll(stopApp);

async function createRide(path, status = 'completed') {
  const ride = await Ride.create({ drv: 'Demo Driver', own: 'demo-driver-id', path, time: '09:00', date: '2026-12-13', status });
  return String(ride._id);
}

async function createBooking({ pid, rid, f, t, seats = 1, fare = 0, fee = 0, st = 'confirmed', tripCompletedAt = null }) {
  return Booking.create({ pid, rid, pn: 'Demo Passenger', f, t, seats, fare, fee, st, tripCompletedAt });
}

describe('impact endpoints', () => {
  it('returns exact per-user impact and excludes cancelled bookings', async () => {
    const user = await registerUser(app);
    const rideId = await createRide(['ec', 'hsr', 'kor']);
    await createBooking({ pid: user.id, rid: rideId, f: 'ec', t: 'kor', seats: 2, fare: 100, fee: 10 });
    await createBooking({ pid: user.id, rid: rideId, f: 'ec', t: 'hsr', fare: 50, fee: 5, st: 'cancelled' });

    const response = await request(app).get('/api/impact').set(user.auth);
    const distance = km(['ec', 'hsr', 'kor']);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      completedBookings: 1,
      sharedKilometres: distance,
      passengerKilometres: +(distance * 2).toFixed(1),
      moneySpent: 110,
      co2FactorKgPerPassengerKilometre: 0.12,
      co2AvoidedEstimateKg: +(distance * 2 * 0.12).toFixed(2)
    });
  });

  it('allows only administrators to view platform impact', async () => {
    const user = await registerUser(app);
    const other = await registerUser(app);
    const rideId = await createRide(['kor', 'mg']);
    await createBooking({ pid: user.id, rid: rideId, f: 'kor', t: 'mg', fare: 40 });
    await createBooking({ pid: other.id, rid: rideId, f: 'kor', t: 'mg', fare: 60 });

    expect((await request(app).get('/api/analytics/impact').set(user.auth)).status).toBe(403);
    expect((await request(app).get('/api/analytics/impact')).status).toBe(401);
    const response = await request(app).get('/api/analytics/impact').set(admin.auth);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ completedBookings: 3, moneySpent: 210 });
  });
});
