const request = require('supertest');
const { startApp, stopApp, registerUser, createApprovedDriver, publishRide } = require('./helpers');

let app;
let admin;
beforeAll(async () => {
  app = await startApp();
  const { loginAdmin } = require('./helpers');
  admin = await loginAdmin(app);
});
afterAll(stopApp);

describe('hub and fare estimate endpoints', () => {
  it('returns all city hubs and validates authentication', async () => {
    expect((await request(app).get('/api/hubs')).status).toBe(401);
    const user = await registerUser(app);
    const res = await request(app).get('/api/hubs').set(user.auth);
    expect(res.status).toBe(200);
    expect(res.body).toContainEqual({ id: 'ec', name: 'Electronic City' });
    expect(res.body).toContainEqual({ id: 'wf', name: 'Whitefield' });
  });

  it('returns distance and fare that match the booking charge', async () => {
    const driver = await createApprovedDriver(app, admin);
    const ride = await publishRide(app, driver, { path: ['ec', 'hsr', 'kor'], rate: 8, time: '09:45' });
    const passenger = await registerUser(app);
    const estimate = await request(app).get('/api/fare-estimate?from=ec&to=kor&rate=8&seats=2').set(passenger.auth);
    expect(estimate.status).toBe(200);
    expect(estimate.body).toMatchObject({ path: ['ec', 'hsr', 'kor'], rate: 8, seats: 2 });
    const booking = await request(app).post('/api/bookings').set(passenger.auth).send({
      rid: ride._id, f: 'ec', t: 'kor', seats: 2, fare: 0, fee: 0
    });
    expect(booking.status).toBe(201);
    expect(booking.body).toMatchObject({ fare: estimate.body.fare, fee: estimate.body.fee });
  });

  it.each([
    ['unknown hub', 'ec', 'unknown', 8, 1],
    ['same hub', 'ec', 'ec', 8, 1],
    ['rate below minimum', 'ec', 'wf', 0, 1],
    ['rate above maximum', 'ec', 'wf', 51, 1],
    ['invalid seat count', 'ec', 'wf', 8, 0]
  ])('rejects %s', async (_label, from, to, rate, seats) => {
    const user = await registerUser(app);
    const res = await request(app).get(`/api/fare-estimate?from=${from}&to=${to}&rate=${rate}&seats=${seats}`).set(user.auth);
    expect(res.status).toBe(400);
  });
});
