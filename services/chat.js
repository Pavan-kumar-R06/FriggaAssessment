// Shared chat logic used by both the REST routes and the WebSocket server.
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Message = require('../models/Message');
const Ride = require('../models/Ride');

const INACTIVE_BOOKING = ['cancelled', 'rejected', 'ride-cancelled'];

async function canAccessConversation(rideId, user) {
  if (user.role === 'admin') return true;
  if (mongoose.isValidObjectId(rideId)) {
    const ride = await Ride.findById(rideId).select('own');
    if (ride && String(ride.own) === user.id) return true;
  }
  return Boolean(await Booking.exists({
    rid: String(rideId),
    pid: user.id,
    st: { $nin: INACTIVE_BOOKING }
  }));
}

const toWire = m => {
  const o = typeof m.toObject === 'function' ? m.toObject() : m;
  return { ...o, id: String(o._id), _id: String(o._id) };
};

class ChatError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function createMessage(rideId, user, rawText) {
  if (!await canAccessConversation(rideId, user)) {
    throw new ChatError(403, 'You are not a participant in this ride conversation.');
  }
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text || text.length > 2000) throw new ChatError(400, 'Message must contain 1 to 2000 characters.');
  const message = await Message.create({
    rid: String(rideId),
    uid: user.id,
    n: user.name,
    t: text,
    tm: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  });
  return toWire(message);
}

// Everyone who should receive live messages for a ride: its driver + active passengers.
async function participantIds(rideId) {
  const ids = new Set();
  if (mongoose.isValidObjectId(rideId)) {
    const ride = await Ride.findById(rideId).select('own').lean();
    if (ride) ids.add(String(ride.own));
  }
  const pids = await Booking.distinct('pid', { rid: String(rideId), st: { $nin: INACTIVE_BOOKING } });
  pids.forEach(p => ids.add(String(p)));
  return [...ids];
}

module.exports = { canAccessConversation, createMessage, participantIds, toWire, ChatError };
