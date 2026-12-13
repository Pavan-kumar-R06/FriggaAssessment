const express = require('express');
const mongoose = require('mongoose');
const SavedRoute = require('../models/SavedRoute');
const { validateHubPair } = require('../services/validation');

const MAX_SAVED_ROUTES = 10;
const VEHICLE_TYPES = ['car', 'bike', 'scooter'];
const router = express.Router();

router.get('/saved-routes', async (req, res) => {
  try {
    const savedRoutes = await SavedRoute.find({ uid: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json(savedRoutes);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch saved routes.' });
  }
});

router.post('/saved-routes', async (req, res) => {
  const { name, from, to, vtype } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
    return res.status(400).json({ error: 'Name must be between 1 and 40 characters.' });
  }
  const hubError = validateHubPair(from, to);
  if (hubError) return res.status(400).json({ error: hubError });
  if (vtype !== undefined && vtype !== null && !VEHICLE_TYPES.includes(vtype)) {
    return res.status(400).json({ error: 'Vehicle type must be car, bike, or scooter.' });
  }

  try {
    const duplicate = await SavedRoute.exists({ uid: req.user.id, from, to });
    if (duplicate) return res.status(409).json({ error: 'This route is already saved.' });
    const count = await SavedRoute.countDocuments({ uid: req.user.id });
    if (count >= MAX_SAVED_ROUTES) return res.status(409).json({ error: 'You can save up to 10 routes.' });

    const savedRoute = await SavedRoute.create({ uid: req.user.id, name: name.trim(), from, to, vtype: vtype || null });
    res.status(201).json(savedRoute);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'This route is already saved.' });
    if (err instanceof mongoose.Error.ValidationError) return res.status(400).json({ error: 'Invalid saved route.' });
    res.status(500).json({ error: 'Failed to save route.' });
  }
});

router.delete('/saved-routes/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid saved route id.' });
  try {
    const savedRoute = await SavedRoute.findOneAndDelete({ _id: req.params.id, uid: req.user.id });
    if (!savedRoute) return res.status(404).json({ error: 'Saved route not found.' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete saved route.' });
  }
});

module.exports = router;
