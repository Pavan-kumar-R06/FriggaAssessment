const express = require('express');
const Booking = require('../models/Booking');
const Message = require('../models/Message');
const Ride = require('../models/Ride');
const chat = require('../services/chat');
const { broadcastMessage } = require('../services/chat-socket');

const router = express.Router();

// Catch-up endpoint: used after a WebSocket reconnect and as a fallback when sockets are unavailable.
router.get('/messages/inbox', async (req, res) => {
  try {
    const [ownedRideIds, bookedRideIds] = await Promise.all([
      Ride.distinct('_id', { own: req.user.id }),
      Booking.distinct('rid', { pid: req.user.id, st: { $nin: ['cancelled','rejected','ride-cancelled'] } })
    ]);
    const rideIds=[...new Set([...ownedRideIds,...bookedRideIds].map(String))];
    if(!rideIds.length)return res.json([]);
    const requestedAfter=Date.parse(req.query.after);
    const after=new Date(Number.isFinite(requestedAfter)?requestedAfter:Date.now()-300000);
    const messages=await Message.find({
      rid:{$in:rideIds},
      uid:{$ne:req.user.id},
      createdAt:{$gt:after}
    }).sort({createdAt:-1}).limit(50).lean();
    res.json(messages.map(chat.toWire));
  }catch(err){
    res.status(500).json({error:'Failed to fetch recent messages.'});
  }
});

// Conversation history (loaded when a chat opens).
router.get('/messages/:rideId', async (req, res) => {
  try {
    if (!await chat.canAccessConversation(req.params.rideId, req.user)) {
      return res.status(403).json({ error: 'You are not a participant in this ride conversation.' });
    }
    const messages = await Message.find({ rid: String(req.params.rideId) }).sort({ createdAt: -1 }).limit(100).lean();
    messages.reverse();
    res.json(messages.map(chat.toWire));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch ride messages.' });
  }
});

// HTTP send (fallback). Also pushes the message to connected WebSocket clients.
router.post('/messages/:rideId', async (req, res) => {
  try {
    const message = await chat.createMessage(req.params.rideId, req.user, req.body.text);
    res.status(201).json(message);
    broadcastMessage(message.rid, message);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to send ride message.' });
  }
});

module.exports = router;
