const { km } = require('./city-graph');

const CO2_KG_PER_PASSENGER_KM = 0.12;
const EXCLUDED_BOOKING_STATUSES = new Set(['cancelled', 'rejected', 'ride-cancelled', 'waitlisted']);

function calculateImpact(bookings, rides) {
  const ridesById = rides instanceof Map
    ? rides
    : new Map(rides.map(ride => [String(ride._id || ride.id), ride]));
  const totals = { completedBookings: 0, sharedKilometres: 0, passengerKilometres: 0, moneySpent: 0 };

  for (const booking of bookings) {
    if (EXCLUDED_BOOKING_STATUSES.has(booking.st)) continue;
    const ride = ridesById.get(String(booking.rid));
    if (!ride || booking.st !== 'confirmed' || (!booking.tripCompletedAt && ride.status !== 'completed')) continue;
    const from = ride.path.indexOf(booking.f);
    const to = ride.path.indexOf(booking.t);
    if (from < 0 || to <= from) continue;

    const distance = km(ride.path, from, to);
    const seats = Math.max(1, Number(booking.seats) || 1);
    totals.completedBookings += 1;
    totals.sharedKilometres += distance;
    totals.passengerKilometres += distance * seats;
    totals.moneySpent += Number(booking.fare || 0) + Number(booking.fee || 0);
  }

  totals.sharedKilometres = +totals.sharedKilometres.toFixed(1);
  totals.passengerKilometres = +totals.passengerKilometres.toFixed(1);
  totals.moneySpent = +totals.moneySpent.toFixed(2);
  return {
    ...totals,
    co2FactorKgPerPassengerKilometre: CO2_KG_PER_PASSENGER_KM,
    co2AvoidedEstimateKg: +(totals.passengerKilometres * CO2_KG_PER_PASSENGER_KM).toFixed(2)
  };
}

module.exports = { calculateImpact, CO2_KG_PER_PASSENGER_KM };
