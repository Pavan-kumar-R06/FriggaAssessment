/* Shared test helpers: an in-memory MongoDB, the Express app, and small builders for users, vehicles and rides. */
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const ADMIN = { email: 'admin@test.local', password: 'AdminPassw0rd!!' };
let mongod;
let counter = 0;

/* Environment variables must be set BEFORE server.js is loaded, because it reads them at start-up. */
async function startApp() {
  mongod = await MongoMemoryServer.create();
  process.env.NODE_ENV = 'test';
  process.env.MONGO_URI = mongod.getUri('urbanride_test');
  process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123456';
  process.env.ADMIN_EMAIL = ADMIN.email;
  process.env.ADMIN_PASSWORD = ADMIN.password;
  return require('../server');
}

async function stopApp() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

const bearer = token => ({ Authorization: `Bearer ${token}` });

async function registerUser(app, overrides = {}) {
  counter += 1;
  const body = { name: `Test User ${counter}`, email: `user${counter}@test.local`, password: 'Passw0rd!', ...overrides };
  const res = await request(app).post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`registerUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { id: res.body.user.id, token: res.body.token, auth: bearer(res.body.token), user: res.body.user, email: body.email };
}

async function loginAdmin(app) {
  const res = await request(app).post('/api/auth/login').send({ ...ADMIN, asAdmin: true });
  if (res.status !== 200) throw new Error(`admin login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { id: res.body.user.id, auth: bearer(res.body.token) };
}

const vehicle = (type = 'car') => ({ type, make: 'Honda', model: 'City', reg: `KA01AB${1000 + counter}`, year: 2021 });

/* A registered driver whose vehicle the administrator has already approved. */
async function createApprovedDriver(app, admin, type = 'car') {
  const driver = await registerUser(app, { vehicle: vehicle(type) });
  const res = await request(app).put(`/api/users/${driver.id}`).set(admin.auth).send({ car: { st: 'approved' } });
  if (res.status !== 200) throw new Error(`vehicle approval failed: ${res.status} ${JSON.stringify(res.body)}`);
  return driver;
}

const dateOffset = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

const ridePayload = (overrides = {}) => ({
  path: ['ec', 'hsr', 'kor'],
  time: '09:00',
  date: dateOffset(1),
  cap: 3,
  seats: 3,
  rate: 8,
  pf: ['ac'],
  rep: 'Once',
  note: 'Meet at the main gate',
  ...overrides
});

async function publishRide(app, driver, overrides) {
  const res = await request(app).post('/api/rides').set(driver.auth).send(ridePayload(overrides));
  if (res.status !== 201) throw new Error(`publishRide failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

const balanceOf = async (app, user) => (await request(app).get('/api/wallet').set(user.auth)).body.balance;

module.exports = { startApp, stopApp, registerUser, loginAdmin, createApprovedDriver, publishRide, ridePayload, dateOffset, bearer, balanceOf, ADMIN };
