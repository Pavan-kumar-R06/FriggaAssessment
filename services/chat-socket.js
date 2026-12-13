// WebSocket layer for ride chat.
//
// Protocol (JSON text frames)
//   client -> server  { type:'auth', token }                 first frame, required
//                     { type:'send', rid, text, cid }        send a message (cid = client id for the ack)
//                     { type:'ping' }
//   server -> client  { type:'ready' }                       auth accepted
//                     { type:'message', message }            new message in a ride you take part in
//                     { type:'ack', cid, message }           your own send was stored
//                     { type:'error', cid?, error, code? }
//                     { type:'pong' }
const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../middleware/auth');
const chat = require('./chat');

const clients = new Map();            // userId -> Set<WebSocket>
const AUTH_TIMEOUT_MS = 5000;
const HEARTBEAT_MS = 30000;
const RATE_LIMIT = { max: 15, windowMs: 10000 };

const json = (ws, payload) => { if (ws.readyState === 1) ws.send(JSON.stringify(payload)); };

function addClient(userId, ws) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId).add(ws);
}
function removeClient(userId, ws) {
  const set = clients.get(userId);
  if (!set) return;
  set.delete(ws);
  if (!set.size) clients.delete(userId);
}

/** Push a stored message to every connected participant of its ride. */
async function broadcastMessage(rideId, message) {
  if (!clients.size) return; // nobody connected to this process (e.g. serverless): skip the DB lookup
  try {
    const ids = await chat.participantIds(rideId);
    ids.forEach(id => (clients.get(id) || []).forEach(ws => json(ws, { type: 'message', message })));
  } catch (err) {
    console.error('Chat broadcast failed:', err.message);
  }
}

function attachChatSocket(server, { ensureDb } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== '/ws') return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
  });

  wss.on('connection', ws => {
    let user = null;
    let hits = [];
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    const authTimer = setTimeout(() => { if (!user) ws.close(4401, 'Authentication timed out'); }, AUTH_TIMEOUT_MS);

    ws.on('message', async raw => {
      let data;
      try { data = JSON.parse(raw.toString()); } catch (e) { return json(ws, { type: 'error', error: 'Invalid message format.' }); }

      if (data.type === 'ping') return json(ws, { type: 'pong' });

      if (data.type === 'auth') {
        if (user) return;
        const secret = getJwtSecret();
        try {
          const p = jwt.verify(String(data.token || ''), secret);
          user = { id: p.sub, role: p.role, name: p.name };
        } catch (e) {
          json(ws, { type: 'error', code: 'auth', error: 'Session expired. Please sign in again.' });
          return ws.close(4401, 'Unauthorized');
        }
        clearTimeout(authTimer);
        addClient(user.id, ws);
        return json(ws, { type: 'ready' });
      }

      if (!user) return json(ws, { type: 'error', code: 'auth', error: 'Authenticate first.' });

      if (data.type === 'send') {
        const now = Date.now();
        hits = hits.filter(t => now - t < RATE_LIMIT.windowMs);
        if (hits.length >= RATE_LIMIT.max) return json(ws, { type: 'error', cid: data.cid, error: 'You are sending messages too fast.' });
        hits.push(now);
        try {
          if (ensureDb) await ensureDb();
          const message = await chat.createMessage(data.rid, user, data.text);
          json(ws, { type: 'ack', cid: data.cid, message });
          await broadcastMessage(message.rid, message);
        } catch (err) {
          json(ws, { type: 'error', cid: data.cid, error: err.status ? err.message : 'Failed to send ride message.' });
        }
      }
    });

    ws.on('close', () => { clearTimeout(authTimer); if (user) removeClient(user.id, ws); });
    ws.on('error', () => ws.terminate());
  });

  // Drop dead connections (phones that lost signal, closed laptops...).
  const heartbeat = setInterval(() => {
    wss.clients.forEach(ws => {
      if (!ws.isAlive) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));

  return wss;
}

module.exports = { attachChatSocket, broadcastMessage };
