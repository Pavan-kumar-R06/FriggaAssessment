const { route, km, priceFor } = require('./city-graph');

function calculateFare(path, fromIndex, toIndex, rate, seats) {
  const distanceKm = km(path, fromIndex, toIndex);
  const pricing = priceFor(distanceKm, Number(rate), Number(seats));
  return { distanceKm, base: pricing.base, fare: pricing.base, fee: pricing.fee, total: pricing.total, perSeat: pricing.perSeat };
}

function estimateFare(from, to, rate, seats) {
  const path = route(from, to);
  if (!path) return null;
  return { path, ...calculateFare(path, 0, path.length - 1, rate, seats), rate: Number(rate), seats: Number(seats) };
}

module.exports = { calculateFare, estimateFare };
