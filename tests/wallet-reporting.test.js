const request = require('supertest');
const WalletTxn = require('../models/WalletTxn');
const { startApp, stopApp, registerUser } = require('./helpers');

let app;
beforeAll(async () => { app = await startApp(); });
afterAll(stopApp);

describe('wallet reporting', () => {
  it('aggregates only the signed-in user transactions by type and date range', async () => {
    const user = await registerUser(app);
    const other = await registerUser(app);
    await WalletTxn.create([
      { uid: user.id, type: 'topup', amount: 100, note: 'First top-up', createdAt: new Date('2026-01-10T12:00:00Z') },
      { uid: user.id, type: 'topup', amount: 200, note: 'Second top-up', createdAt: new Date('2026-02-10T12:00:00Z') },
      { uid: user.id, type: 'ride_payment', amount: -50, note: 'Fare', createdAt: new Date('2026-02-15T12:00:00Z') },
      { uid: other.id, type: 'topup', amount: 900, note: 'Other user', createdAt: new Date('2026-02-10T12:00:00Z') }
    ]);

    const all = await request(app).get('/api/wallet/summary').set(user.auth);
    expect(all.status).toBe(200);
    expect(all.body).toMatchObject({
      types: {
        topup: { total: 300, count: 2 },
        credit: { total: 500, count: 1 },
        ride_payment: { total: -50, count: 1 }
      },
      moneyIn: 800,
      moneyOut: 50
    });

    const filtered = await request(app).get('/api/wallet/summary?from=2026-02-01&to=2026-02-28').set(user.auth);
    expect(filtered.body).toMatchObject({
      types: {
        topup: { total: 200, count: 1 },
        ride_payment: { total: -50, count: 1 }
      },
      moneyIn: 200,
      moneyOut: 50
    });
    expect(filtered.body.types).not.toHaveProperty('platform_fee');
  });

  it.each([
    ['invalid calendar date', '2026-02-31', '2026-03-01'],
    ['reversed dates', '2026-03-02', '2026-03-01'],
    ['range longer than one year', '2025-01-01', '2026-02-02']
  ])('rejects %s', async (_label, from, to) => {
    const user = await registerUser(app);
    const res = await request(app).get(`/api/wallet/summary?from=${from}&to=${to}`).set(user.auth);
    expect(res.status).toBe(400);
  });

  it('exports the current user statement as downloadable CSV with escaped note fields', async () => {
    const user = await registerUser(app);
    await WalletTxn.create({
      uid: user.id,
      type: 'topup',
      amount: 100,
      note: 'Top-up, "special"',
      createdAt: new Date('2026-02-10T12:00:00Z')
    });
    const res = await request(app).get('/api/wallet/statement.csv').set(user.auth);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment;.*urbanride-wallet-statement\.csv/);
    expect(res.text).toContain('"Top-up, ""special"""');
    expect(res.text).not.toContain('Other user');
  });

  it('requires authentication for summary and statement endpoints', async () => {
    expect((await request(app).get('/api/wallet/summary')).status).toBe(401);
    expect((await request(app).get('/api/wallet/statement.csv')).status).toBe(401);
  });
});
