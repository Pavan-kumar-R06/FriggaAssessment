// Tiny reconnecting WebSocket client for ride chat.
import { TOKEN_KEY } from './api';

let ws = null;
let ready = false;
let wantOpen = false;
let attempts = 0;
let reconnectTimer = null;
let pingTimer = null;
const pending = new Map(); // cid -> { resolve, reject, timer }
const messageHandlers = new Set();
const statusHandlers = new Set();
let cidCounter = 0;

const setReady = v => { if (ready !== v) { ready = v; statusHandlers.forEach(fn => fn(v)); } };
// Same-origin by default. Set VITE_WS_URL (e.g. wss://urbanride-ws.onrender.com/ws) when the socket
// server lives on a different host than the frontend. Set VITE_WS_DISABLED=true to turn sockets off.
const WS_OFF = String(import.meta.env.VITE_WS_DISABLED || '') === 'true';
const wsUrl = () => import.meta.env.VITE_WS_URL || ((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
const MAX_FAILED_ATTEMPTS = 4; // hosts without WebSocket support (e.g. Vercel serverless): give up, polling takes over
let everReady = false;

function failPending(reason) {
  pending.forEach(p => { clearTimeout(p.timer); p.reject(new Error(reason)); });
  pending.clear();
}

function open() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!wantOpen || !token || ws) return;
  let sock;
  try { sock = new WebSocket(wsUrl()); } catch (e) { return scheduleReconnect(); }
  ws = sock;

  sock.onopen = () => sock.send(JSON.stringify({ type: 'auth', token }));

  sock.onmessage = ev => {
    let d; try { d = JSON.parse(ev.data); } catch (e) { return; }
    if (d.type === 'ready') {
      attempts = 0; everReady = true; setReady(true);
      clearInterval(pingTimer);
      pingTimer = setInterval(() => { if (sock.readyState === 1) sock.send('{"type":"ping"}'); }, 25000);
    } else if (d.type === 'message') {
      messageHandlers.forEach(fn => fn(d.message));
    } else if (d.type === 'ack' && pending.has(d.cid)) {
      const p = pending.get(d.cid); clearTimeout(p.timer); pending.delete(d.cid); p.resolve(d.message);
    } else if (d.type === 'error' && d.cid && pending.has(d.cid)) {
      const p = pending.get(d.cid); clearTimeout(p.timer); pending.delete(d.cid); p.reject(new Error(d.error));
    }
  };

  sock.onclose = ev => {
    clearInterval(pingTimer);
    ws = null; setReady(false); failPending('Connection lost.');
    if (ev.code === 4401) { wantOpen = false; return; } // bad/expired token: do not retry
    scheduleReconnect();
  };
  sock.onerror = () => { try { sock.close(); } catch (e) { /* ignore */ } };
}

function scheduleReconnect() {
  if (!wantOpen) return;
  if (!everReady && attempts >= MAX_FAILED_ATTEMPTS) { wantOpen = false; return; }
  clearTimeout(reconnectTimer);
  const delay = Math.min(15000, 500 * 2 ** attempts++) + Math.random() * 300;
  reconnectTimer = setTimeout(open, delay);
}

export function connectSocket() { if (WS_OFF) return; wantOpen = true; attempts = 0; open(); }
export function disconnectSocket() {
  wantOpen = false; clearTimeout(reconnectTimer); clearInterval(pingTimer);
  if (ws) { try { ws.close(1000); } catch (e) { /* ignore */ } }
  ws = null; setReady(false); failPending('Disconnected.');
}
export const isSocketReady = () => ready;
export const onSocketMessage = fn => { messageHandlers.add(fn); return () => messageHandlers.delete(fn); };
export const onSocketStatus = fn => { statusHandlers.add(fn); return () => statusHandlers.delete(fn); };

/** Send a chat message over the socket. Resolves with the stored message, rejects on failure. */
export function sendSocketMessage(rid, text) {
  return new Promise((resolve, reject) => {
    if (!ready || !ws || ws.readyState !== 1) return reject(new Error('Socket not connected.'));
    const cid = 'c' + Date.now() + '_' + (cidCounter++);
    const timer = setTimeout(() => { pending.delete(cid); reject(new Error('Send timed out.')); }, 8000);
    pending.set(cid, { resolve, reject, timer });
    ws.send(JSON.stringify({ type: 'send', rid: String(rid), text, cid }));
  });
}
