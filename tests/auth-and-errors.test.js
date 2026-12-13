const request = require('supertest');
const { startApp, stopApp, registerUser } = require('./helpers');

let app;
beforeAll(async () => { app = await startApp(); });
afterAll(stopApp);

const register = body => request(app).post('/api/auth/register').send({ name: 'Asha Rao', email: 'asha@test.local', password: 'Passw0rd!', ...body });

describe('registration', () => {
  it('creates an account, returns a token and a ₹500 welcome credit, and never returns the password', async () => {
    const res = await register({ email: 'new.user@test.local' });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: 'new.user@test.local', role: 'user', walletBalance: 500 });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it.each([
    ['an email without @', { email: 'not-an-email' }, /valid email/i],
    ['a one-letter name', { name: 'A' }, /name must be/i],
    ['a missing name', { name: undefined }, /required/i],
    ['a password under 6 characters', { password: 'abc' }, /at least 6/i],
    ['an over-long password (72+ bytes)', { password: 'x'.repeat(80) }, /72/],
    ['a name sent as an object', { name: { $gt: '' } }, /required/i],
    ['an email sent as an object', { email: { $ne: null } }, /required/i],
  ])('rejects %s with 400', async (_label, body, message) => {
    const res = await register(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
  });

  it('rejects a duplicate email with 409, ignoring letter case', async () => {
    await register({ email: 'dupe@test.local' });
    const res = await register({ email: 'DUPE@test.local' });
    expect(res.status).toBe(409);
  });
});

describe('login', () => {
  beforeAll(() => register({ email: 'login@test.local', password: 'Passw0rd!' }));

  it('logs in with the right password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'LOGIN@test.local', password: 'Passw0rd!' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  it('gives the same 401 message for a wrong password and an unknown email', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: 'login@test.local', password: 'WrongPass1' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.local', password: 'Passw0rd!' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  it('answers 400 (not 500) when the email or password is not a string', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
  });

  it('keeps regular users out of the admin portal, and admins out of the user portal', async () => {
    const asAdmin = await request(app).post('/api/auth/login').send({ email: 'login@test.local', password: 'Passw0rd!', asAdmin: true });
    expect(asAdmin.status).toBe(403);
    const { ADMIN } = require('./helpers');
    const adminAsUser = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password });
    expect(adminAsUser.status).toBe(403);
  });
});

describe('authentication guard', () => {
  it('rejects requests without a token, with a garbage token, and accepts a valid one', async () => {
    expect((await request(app).get('/api/rides')).status).toBe(401);
    expect((await request(app).get('/api/rides').set('Authorization', 'Bearer garbage')).status).toBe(401);
    const user = await registerUser(app);
    const me = await request(app).get('/api/auth/me').set(user.auth);
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(user.id);
  });

  it('only lets administrators list users', async () => {
    const user = await registerUser(app);
    expect((await request(app).get('/api/users').set(user.auth)).status).toBe(403);
  });

  it('requires a valid administrator JWT for admin-only routes', async () => {
    const { loginAdmin } = require('./helpers');
    const admin = await loginAdmin(app);

    expect((await request(app).get('/api/users')).status).toBe(401);
    expect((await request(app).get('/api/users').set('Authorization', 'Bearer invalid-token')).status).toBe(401);
    expect((await request(app).get('/api/users').set((await registerUser(app)).auth)).status).toBe(403);
    expect((await request(app).get('/api/users').set(admin.auth)).status).toBe(200);
  });
});

describe('error handling', () => {
  it('answers malformed JSON with a JSON 400, not an HTML stack trace', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.error).toMatch(/valid JSON/i);
    expect(res.text).not.toMatch(/node_modules|\.js:\d+/);
  });

  it('answers an unknown API route with a JSON 404 instead of the React page', async () => {
    const user = await registerUser(app);
    const res = await request(app).get('/api/does-not-exist').set(user.auth);
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
  });

  it('rejects an oversized request body with 413', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'x'.repeat(200000), email: 'big@test.local', password: 'Passw0rd!' });
    expect(res.status).toBe(413);
  });

  it('sends security headers and hides the framework', async () => {
    const res = await request(app).get('/api/status');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows the configured frontend and local Vite CORS origins only', async () => {
    const local = await request(app).get('/api/status').set('Origin', 'http://localhost:5173');
    const unlisted = await request(app).get('/api/status').set('Origin', 'https://unlisted.example');
    expect(local.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(unlisted.headers['access-control-allow-origin']).toBeUndefined();
  });
});
