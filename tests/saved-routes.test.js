const request = require('supertest');
const { startApp, stopApp, registerUser } = require('./helpers');

let app;
beforeAll(async () => { app = await startApp(); });
afterAll(stopApp);

const savedRoutes = user => request(app).get('/api/saved-routes').set(user.auth);
const saveRoute = (user, body) => request(app).post('/api/saved-routes').set(user.auth).send(body);

describe('saved routes', () => {
  it('creates, lists, and deletes a route for its owner', async () => {
    const user = await registerUser(app);
    const created = await saveRoute(user, { name: 'Commute', from: 'ec', to: 'wf', vtype: 'car' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ uid: user.id, name: 'Commute', from: 'ec', to: 'wf', vtype: 'car' });
    expect((await savedRoutes(user)).body).toHaveLength(1);
    expect((await request(app).delete(`/api/saved-routes/${created.body._id}`).set(user.auth)).status).toBe(200);
    expect((await savedRoutes(user)).body).toHaveLength(0);
  });

  it('rejects duplicate routes and unknown or identical hubs', async () => {
    const user = await registerUser(app);
    const route = { name: 'Commute', from: 'ec', to: 'wf' };
    expect((await saveRoute(user, route)).status).toBe(201);
    expect((await saveRoute(user, { ...route, name: 'Work route' })).status).toBe(409);
    expect((await saveRoute(user, { ...route, to: 'atlantis' })).status).toBe(400);
    expect((await saveRoute(user, { ...route, to: 'ec' })).status).toBe(400);
  });

  it('enforces ten saved routes per user', async () => {
    const user = await registerUser(app);
    const pairs = [
      ['ec', 'hsr'], ['ec', 'kor'], ['ec', 'jay'], ['ec', 'mg'], ['ec', 'ind'],
      ['ec', 'mar'], ['ec', 'wf'], ['ec', 'mal'], ['ec', 'ya'], ['ec', 'heb']
    ];
    for (const [i, [from, to]] of pairs.entries()) {
      expect((await saveRoute(user, { name: `Route ${i + 1}`, from, to })).status).toBe(201);
    }
    expect((await saveRoute(user, { name: 'Extra', from: 'hsr', to: 'wf' })).status).toBe(409);
  });

  it('does not allow another user to delete a saved route', async () => {
    const owner = await registerUser(app);
    const other = await registerUser(app);
    const created = await saveRoute(owner, { name: 'Commute', from: 'ec', to: 'wf' });
    const res = await request(app).delete(`/api/saved-routes/${created.body._id}`).set(other.auth);
    expect(res.status).toBe(404);
    expect((await savedRoutes(owner)).body).toHaveLength(1);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/saved-routes')).status).toBe(401);
  });
});
