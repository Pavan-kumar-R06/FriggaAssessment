const express = require('express');
const { CITY_GEO, P } = require('../services/city-graph');
const { validateFareEstimate } = require('../services/validation');
const { estimateFare } = require('../services/fare');

const router = express.Router();

router.get('/hubs', (req, res) => {
  res.json(Object.keys(CITY_GEO).map(id => ({ id, name: P[id][0] })));
});

router.get('/fare-estimate', (req, res) => {
  const { from, to, rate, seats } = req.query;
  const problem = validateFareEstimate(from, to, rate, seats);
  if (problem) return res.status(400).json({ error: problem });
  const estimate = estimateFare(from, to, rate, seats);
  if (!estimate) return res.status(400).json({ error: 'No route is available between those hubs.' });
  res.json(estimate);
});

module.exports = router;
