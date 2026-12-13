const request = require('supertest');
const mongoose = require('mongoose');
const Network = require('../models/Network');
const { startApp, stopApp, registerUser, loginAdmin, createApprovedDriver, publishRide, ridePayload, balanceOf, dateOffset } = require('./helpers');

let app;
let admin;
beforeAll(async () => {
  app = await startApp();
  admin = await loginAdmin(app);
});
afterAll(stopApp);

const post = (path, user, body) => request(app).post(path).set(user.auth).send(body);
const put = (path, user, body) => request(app).put(path).set(user.auth).send(body);
const book = (user, ride, overrides = {}) => post('/api/bookings', user, { rid: ride._id, f: 'ec', t: 'kor', seats: 1, ...overrides });
const departureSoon = () => {
  const date = new Date(Date.now() + 5 * 60000);
  const pad = value => String(value).padStart(2, '0');
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`
  };
};

describe('publishing a ride: permissions', () => {
  it('blocks users without a vehicle and drivers whose vehicle is not yet approved', async () => {
    const noVehicle = await registerUser(app);
    expect((await post('/api/rides', noVehicle, ridePayload())).status).toBe(403);

    const pending = await registerUser(app, { vehicle: { type: 'car', make: 'Honda', model: 'City', reg: 'KA01ZZ9999', year: 2020 } });
    const res = await post('/api/rides', pending, ridePayload());
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/not been verified/i);
  });

  it('blocks a vehicle that is due for service until the fee is paid', async () => {
    const driver = await createApprovedDriver(app, admin);
    await put(`/api/users/${driver.id}`, admin, { car: { maintenance: 'due' } });
    const res = await post('/api/rides', driver, ridePayload());
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/service/i);
  });
});

describe('publishing a ride: input validation', () => {
  let driver;
  beforeAll(async () => { driver = await createApprovedDriver(app, admin); });

  it.each([
    ['no route', { path: undefined }, /route/i],
    ['a one-stop route', { path: ['ec'] }, /between 2 and 20/i],
    ['an unknown stop', { path: ['ec', 'atlantis'] }, /unknown stop/i],
    ['stops that are not connected by a road', { path: ['ec', 'wf'] }, /connected roads/i],
    ['a route sent as text', { path: 'ec,hsr' }, /route/i],
    ['an impossible time', { time: '25:99' }, /time/i],
    ['a missing time', { time: undefined }, /time/i],
    ['a date that does not exist', { date: '2026-02-31' }, /calendar date/i],
    ['a date in the past', { date: '2020-01-01' }, /past/i],
    ['a zero rate', { rate: 0 }, /rate/i],
    ['a huge rate', { rate: 5000 }, /rate/i],
    ['a rate that is not a number', { rate: 'cheap' }, /rate/i],
    ['an unknown repeat option', { rep: 'Sometimes' }, /repeat/i],
    ['an over-long note', { note: 'x'.repeat(301) }, /note/i],
    ['preferences that are not a list', { pf: 'ac' }, /preferences/i],
  ])('rejects %s with 400 and a clear message', async (_label, overrides, message) => {
    const res = await post('/api/rides', driver, ridePayload(overrides));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
  });

  it('publishes a valid ride, and refuses the identical ride a second time (409)', async () => {
    const payload = ridePayload({ time: '07:45' });
    const first = await post('/api/rides', driver, payload);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ own: driver.id, status: 'scheduled', seats: 3, vtype: 'car' });
    const second = await post('/api/rides', driver, payload);
    expect(second.status).toBe(409);
  });

  it('limits a bike to one seat, whatever the request asks for', async () => {
    const rider = await createApprovedDriver(app, admin, 'bike');
    const ride = await publishRide(app, rider, { cap: 4, seats: 4 });
    expect(ride).toMatchObject({ vtype: 'bike', cap: 1, seats: 1 });
  });
});

describe('booking a ride', () => {
  let driver;
  let sharedRide; // one ride reused by the "rejects ..." cases (publishing the same ride twice is itself blocked)
  beforeAll(async () => {
    driver = await createApprovedDriver(app, admin);
    sharedRide = await publishRide(app, driver, { time: '10:30' });
  });

  it('creates a pending booking, takes a seat and calculates the fare on the server', async () => {
    const ride = await publishRide(app, driver, { time: '10:00' });
    const passenger = await registerUser(app);
    const res = await book(passenger, ride, { fare: 1, fee: 0 }); // the client-supplied fare must be ignored
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ st: 'pending', pid: passenger.id, seats: 1 });
    expect(res.body.fare).toBeGreaterThan(1);

    const rides = (await request(app).get('/api/rides').set(passenger.auth)).body;
    expect(rides.find(r => r._id === ride._id).seats).toBe(2);
  });

  it.each([
    ['a stop that is not on the route', { f: 'wf' }, 400, /route/i],
    ['drop-off before pickup', { f: 'kor', t: 'ec' }, 400, /order/i],
    ['zero seats', { seats: 0 }, 400, /seat/i],
    ['a fractional seat count', { seats: 1.5 }, 400, /seat/i],
  ])('rejects %s', async (_label, overrides, status, message) => {
    const passenger = await registerUser(app);
    const res = await book(passenger, sharedRide, overrides);
    expect(res.status).toBe(status);
    expect(res.body.error).toMatch(message);
  });

  it('does not let a driver book their own ride', async () => {
    const ride = await publishRide(app, driver, { time: '11:00' });
    const res = await book(driver, ride);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/own ride/i);
  });

  it('waitlists a booking when the ride is full, and promotes it when a seat is released', async () => {
    const ride = await publishRide(app, driver, { time: '11:30', cap: 1, seats: 1 });
    const first = await registerUser(app);
    const second = await registerUser(app);

    const taken = await book(first, ride);
    const waiting = await book(second, ride);
    expect(taken.body.st).toBe('pending');
    expect(waiting.body.st).toBe('waitlisted');

    const cancel = await put(`/api/bookings/${taken.body._id}`, first, { st: 'cancelled' });
    expect(cancel.status).toBe(200);

    const bookings = (await request(app).get('/api/bookings').set(second.auth)).body;
    expect(bookings.find(b => b._id === waiting.body._id).st).toBe('pending');
  });

  it('lets only the right people change a booking', async () => {
    const ride = await publishRide(app, driver, { time: '12:00' });
    const passenger = await registerUser(app);
    const stranger = await registerUser(app);
    const booking = (await book(passenger, ride)).body;

    expect((await put(`/api/bookings/${booking._id}`, passenger, { st: 'confirmed' })).status).toBe(403); // passengers can only cancel
    expect((await put(`/api/bookings/${booking._id}`, stranger, { st: 'cancelled' })).status).toBe(403);
    expect((await put(`/api/bookings/${booking._id}`, driver, { st: 'maybe' })).status).toBe(400);
    expect((await put(`/api/bookings/${booking._id}`, driver, { st: 'confirmed' })).status).toBe(200);
    expect((await put('/api/bookings/not-an-id', driver, { st: 'confirmed' })).status).toBe(400);
  });
});

describe('ride lifecycle and the wallet', () => {
  it('holds the fare when the ride starts and pays the driver when it completes', async () => {
    const driver = await createApprovedDriver(app, admin);
    const passenger = await registerUser(app);
    const ride = await publishRide(app, driver, { time: '13:00' });

    const booking = (await book(passenger, ride)).body;
    await put(`/api/bookings/${booking._id}`, driver, { st: 'confirmed' });
    const fare = booking.fare + booking.fee;
    expect(await balanceOf(app, passenger)).toBe(500); // nothing is charged at booking time

    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'boarding' })).status).toBe(200);
    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'active' })).status).toBe(200);
    expect(await balanceOf(app, passenger)).toBe(500 - fare); // fare is held

    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'completed' })).status).toBe(200);
    expect(await balanceOf(app, passenger)).toBe(500 - fare);
    expect(await balanceOf(app, driver)).toBe(500 + booking.fare); // the driver is paid on completion

    // Completing again must not pay twice.
    await put(`/api/rides/${ride._id}`, driver, { status: 'completed' });
    expect(await balanceOf(app, driver)).toBe(500 + booking.fare);
  });

  it('refuses a booking when the wallet cannot cover the fare', async () => {
    const driver = await createApprovedDriver(app, admin);
    const ride = await publishRide(app, driver, { time: '13:30', path: ['ec', 'hsr', 'kor', 'ind', 'mar', 'wf'], rate: 50 });
    const passenger = await registerUser(app);
    const res = await book(passenger, ride, { f: 'ec', t: 'wf' });
    expect(res.status).toBe(402);
    expect(res.body.error).toMatch(/wallet balance/i);
  });

  it('enforces the allowed status changes and who may make them', async () => {
    const driver = await createApprovedDriver(app, admin);
    const stranger = await registerUser(app);
    const ride = await publishRide(app, driver, { time: '14:00' });

    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'completed' })).status).toBe(409); // cannot skip ahead
    expect((await put(`/api/rides/${ride._id}`, stranger, { status: 'boarding' })).status).toBe(403);
    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'flying' })).status).toBe(400);
    expect((await put(`/api/rides/${ride._id}`, driver, { prog: 7 })).status).toBe(400);
    expect((await put(`/api/rides/${ride._id}`, driver, { rt: 9 })).status).toBe(400);
    expect((await put('/api/rides/not-an-id', driver, { status: 'boarding' })).status).toBe(400);
    expect((await put(`/api/rides/${new mongoose.Types.ObjectId()}`, driver, { status: 'boarding' })).status).toBe(404);

    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'cancelled' })).status).toBe(200);
    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'boarding' })).status).toBe(409); // cancelled is final
  });

  it('only lets the owner (or an admin) delete a ride, and not while passengers are booked', async () => {
    const driver = await createApprovedDriver(app, admin);
    const stranger = await registerUser(app);
    const passenger = await registerUser(app);
    const ride = await publishRide(app, driver, { time: '15:00' });
    await book(passenger, ride);

    expect((await request(app).delete(`/api/rides/${ride._id}`).set(stranger.auth)).status).toBe(403);
    expect((await request(app).delete(`/api/rides/${ride._id}`).set(driver.auth)).status).toBe(409);
    expect((await request(app).delete(`/api/rides/${ride._id}`).set(admin.auth)).status).toBe(200);
  });
});

describe('wallet top-up', () => {
  it('accepts amounts from ₹50 to ₹10,000 and rejects everything else', async () => {
    const user = await registerUser(app);
    for (const amount of [10, 49, 10001, 'abc']) {
      expect((await post('/api/wallet/topup', user, { amount })).status).toBe(400);
    }
    const ok = await post('/api/wallet/topup', user, { amount: 250 });
    expect(ok.status).toBe(201);
    expect(await balanceOf(app, user)).toBe(750);
  });
});

describe('late cancellation, driver cancellation, and network access', () => {
  it('charges a late-cancellation fee and compensates the driver for a confirmed seat', async () => {
    const driver = await createApprovedDriver(app, admin);
    const passenger = await registerUser(app);
    const departure = departureSoon();
    const ride = await publishRide(app, driver, departure);
    const booking = (await book(passenger, ride)).body;
    await put(`/api/bookings/${booking._id}`, driver, { st: 'confirmed' });
    const passengerBalance = await balanceOf(app, passenger);
    const driverBalance = await balanceOf(app, driver);

    const cancelled = await put(`/api/bookings/${booking._id}`, passenger, { st: 'cancelled' });
    expect(cancelled.status).toBe(200);
    const updatedBookings = (await request(app).get('/api/bookings').set(passenger.auth)).body;
    const updated = updatedBookings.find(item => item._id === booking._id);
    expect(updated.cancelFee).toBeGreaterThanOrEqual(10);
    expect(updated.cancelFee).toBeLessThanOrEqual(50);
    expect(await balanceOf(app, passenger)).toBe(passengerBalance - updated.cancelFee);
    expect(await balanceOf(app, driver)).toBe(driverBalance + updated.cancelFee);
  });

  it('refunds a held fare and credits the passenger when the driver cancels', async () => {
    const driver = await createApprovedDriver(app, admin);
    const passenger = await registerUser(app);
    const ride = await publishRide(app, driver, { time: '10:30' });
    const booking = (await book(passenger, ride)).body;
    await put(`/api/bookings/${booking._id}`, driver, { st: 'confirmed' });

    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'boarding' })).status).toBe(200);
    expect((await put(`/api/rides/${ride._id}`, driver, { status: 'active' })).status).toBe(200);
    expect(await balanceOf(app, passenger)).toBe(500 - booking.fare - booking.fee);

    const cancelled = await put(`/api/rides/${ride._id}`, driver, { status: 'cancelled' });
    expect(cancelled.status).toBe(200);
    expect(await balanceOf(app, passenger)).toBe(520);
    const bookings = (await request(app).get('/api/bookings').set(passenger.auth)).body;
    expect(bookings.find(item => item._id === booking._id)).toMatchObject({ st: 'ride-cancelled', paymentState: 'refunded' });
  });

  it('hides a members-only ride from non-members and rejects their booking', async () => {
    const network = await Network.create({
      name: 'Assessment Commuters',
      kind: 'company',
      domain: 'demo.example',
      inviteCode: 'RIDE123',
      createdBy: admin.id
    });
    const driver = await createApprovedDriver(app, admin);
    const join = await post(`/api/networks/${network.id}/join`, driver, {
      orgEmail: 'driver@demo.example',
      idNumber: 'EMP-100',
      inviteCode: 'RIDE123'
    });
    expect(join.status).toBe(200);
    expect((await put(`/api/networks/${network.id}/members/${driver.id}`, admin, { status: 'verified' })).status).toBe(200);

    const ride = await publishRide(app, driver, { time: '16:00', networkId: network.id });
    const outsider = await registerUser(app);
    const visibleRides = await request(app).get('/api/rides').set(outsider.auth);
    expect(visibleRides.body.some(item => item._id === ride._id)).toBe(false);
    const booking = await book(outsider, ride);
    expect(booking.status).toBe(403);
    expect(booking.body.error).toMatch(/private network/i);
  });
});
