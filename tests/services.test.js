/* Unit tests for pure business logic (no database or HTTP involved). */
const { validateRegistration, validateRideInput, validateRideUpdate, validatePath, validateHubPair, validateFareEstimate, validateDateRange, isValidDate, isValidEmail } = require('../services/validation');
const { normalizeVehicle, VEHICLE_TYPES, serviceFeeFor } = require('../services/vehicles');
const { route, km, priceFor, CITY_GEO } = require('../services/city-graph');
const { computeReliability } = require('../services/reliability');
const { estimateFare } = require('../services/fare');
const { calculateImpact, CO2_KG_PER_PASSENGER_KM } = require('../services/impact');

const TODAY = new Date('2026-12-13T10:00:00Z');
const goodRide = { path: ['ec', 'hsr', 'kor'], time: '09:00', date: '2026-12-14', rate: 8, rep: 'Once', pf: ['ac'], note: 'hi' };

describe('validation', () => {
  it('checks e-mail addresses', () => {
    expect(isValidEmail('a@b.co')).toBe(true);
    ['a@b', 'a b@c.com', '@c.com', 'a@.com', '', null, 42].forEach(value => expect(isValidEmail(value)).toBe(false));
  });

  it('checks calendar dates, not just the pattern', () => {
    expect(isValidDate('2026-12-31')).toBe(true);
    expect(isValidDate('2028-02-29')).toBe(true);   // leap year
    ['2026-02-29', '2026-13-01', '2026-1-1', 'tomorrow', '', null].forEach(value => expect(isValidDate(value)).toBe(false));
  });

  it('validates ordered calendar date ranges up to the configured cap', () => {
    expect(validateDateRange('2026-01-01', '2026-12-31')).toBeNull();
    expect(validateDateRange('2026-02-31', '2026-03-01')).toMatch(/real date/i);
    expect(validateDateRange('2026-03-02', '2026-03-01')).toMatch(/after/i);
    expect(validateDateRange('2025-01-01', '2026-02-02')).toMatch(/366 days/i);
  });

  it('accepts a good registration and explains each failure', () => {
    expect(validateRegistration({ name: 'Asha Rao', email: 'a@b.co', password: 'secret1' })).toBeNull();
    expect(validateRegistration({ name: 'A', email: 'a@b.co', password: 'secret1' })).toMatch(/name/i);
    expect(validateRegistration({ name: 'Asha', email: 'nope', password: 'secret1' })).toMatch(/email/i);
    expect(validateRegistration({ name: 'Asha', email: 'a@b.co', password: '123' })).toMatch(/password/i);
    expect(validateRegistration()).toMatch(/required/i);
  });

  it('accepts a good ride and checks every field', () => {
    expect(validateRideInput(goodRide, TODAY)).toBeNull();
    expect(validateRideInput({ ...goodRide, time: '24:00' }, TODAY)).toMatch(/time/i);
    expect(validateRideInput({ ...goodRide, time: '9:00' }, TODAY)).toMatch(/time/i);
    expect(validateRideInput({ ...goodRide, rate: 0 }, TODAY)).toMatch(/rate/i);
    expect(validateRideInput({ ...goodRide, rate: undefined }, TODAY)).toBeNull(); // optional: the model has a default
  });

  it('allows today and yesterday (time-zone tolerance) but not older dates', () => {
    expect(validateRideInput({ ...goodRide, date: '2026-12-13' }, TODAY)).toBeNull();
    expect(validateRideInput({ ...goodRide, date: '2026-12-12' }, TODAY)).toBeNull();
    expect(validateRideInput({ ...goodRide, date: '2026-12-11' }, TODAY)).toMatch(/past/i);
  });

  it('requires known stops joined by real roads', () => {
    expect(validatePath(['ec', 'hsr', 'kor', 'jay'])).toBeNull();
    expect(validatePath(['kor', 'ind', 'mar'])).toBeNull();
    expect(validatePath(['ec', 'hsr', 'xx'])).toMatch(/unknown/i);
    expect(validatePath(['ec', 'wf'])).toMatch(/roads/i);
    expect(validatePath(['ec', 'ec'])).toMatch(/roads/i);
  });

  it('validates distinct known hubs for saved routes', () => {
    expect(validateHubPair('ec', 'wf')).toBeNull();
    expect(validateHubPair('ec', 'atlantis')).toMatch(/valid hubs/i);
    expect(validateHubPair('ec', 'ec')).toMatch(/different/i);
  });

  it('validates fare estimate hubs, rates, and seat counts', () => {
    expect(validateFareEstimate('ec', 'wf', '8', '2')).toBeNull();
    expect(validateFareEstimate('ec', 'ec', '8', '2')).toMatch(/different/i);
    expect(validateFareEstimate('ec', 'unknown', '8', '2')).toMatch(/valid hubs/i);
    expect(validateFareEstimate('ec', 'wf', '0', '2')).toMatch(/rate/i);
    expect(validateFareEstimate('ec', 'wf', '51', '2')).toMatch(/rate/i);
    expect(validateFareEstimate('ec', 'wf', '8', '1.5')).toMatch(/seats/i);
    expect(validateFareEstimate('ec', 'wf', '8', '7')).toMatch(/seats/i);
  });

  it('keeps ride updates inside sensible ranges', () => {
    expect(validateRideUpdate({ status: 'active', prog: 0.5, rt: 4 })).toBeNull();
    expect(validateRideUpdate({})).toBeNull();
    expect(validateRideUpdate({ status: 'nope' })).toMatch(/status/i);
    expect(validateRideUpdate({ prog: 1.2 })).toMatch(/progress/i);
    expect(validateRideUpdate({ prog: '0.5' })).toMatch(/progress/i);
    expect(validateRideUpdate({ rt: 0 })).toMatch(/rating/i);
  });
});

describe('vehicles', () => {
  it('builds a structured vehicle with sensible defaults', () => {
    expect(normalizeVehicle({ make: 'Honda', model: 'City', reg: 'ka01ab1234', year: 2021 })).toMatchObject({ type: 'car', reg: 'KA01AB1234', year: 2021, m: 'Honda City · KA01AB1234' });
  });

  it('reads the registration out of the old free-text format', () => {
    expect(normalizeVehicle('Honda City · KA01 AB 1234').reg).toMatch(/KA01/);
  });

  it('falls back to "car" for an unknown type and drops an impossible year', () => {
    const vehicle = normalizeVehicle({ make: 'X', model: 'Y', type: 'hovercraft', year: 1850 });
    expect(vehicle.type).toBe('car');
    expect(vehicle.year).toBeNull();
  });

  it('returns null when there is nothing to describe', () => {
    expect(normalizeVehicle({})).toBeNull();
  });

  it('knows seat limits and service fees per type', () => {
    expect(VEHICLE_TYPES.bike.maxSeats).toBe(1);
    expect(VEHICLE_TYPES.car.maxSeats).toBe(6);
    expect([serviceFeeFor('car'), serviceFeeFor('bike'), serviceFeeFor('scooter')]).toEqual([500, 250, 200]);
    expect(serviceFeeFor('unknown')).toBe(500);
  });
});

describe('city graph and pricing', () => {
  it('finds a route that starts and ends where asked', () => {
    const path = route('ec', 'wf');
    expect(path[0]).toBe('ec');
    expect(path[path.length - 1]).toBe('wf');
    expect(path.every(stop => CITY_GEO[stop])).toBe(true);
  });

  describe('impact estimates', () => {
    it('counts completed passenger segments and excludes cancelled bookings', () => {
      const rides = [{ _id: 'ride-1', path: ['ec', 'hsr', 'kor'], status: 'completed' }];
      const bookings = [
        { rid: 'ride-1', f: 'ec', t: 'kor', seats: 2, st: 'confirmed', fare: 100, fee: 10 },
        { rid: 'ride-1', f: 'ec', t: 'hsr', seats: 1, st: 'cancelled', fare: 50, fee: 5 }
      ];
      const result = calculateImpact(bookings, rides);
      const distance = km(['ec', 'hsr', 'kor']);
      expect(result).toMatchObject({
        completedBookings: 1,
        sharedKilometres: distance,
        passengerKilometres: +(distance * 2).toFixed(1),
        moneySpent: 110,
        co2FactorKgPerPassengerKilometre: CO2_KG_PER_PASSENGER_KM,
        co2AvoidedEstimateKg: +(distance * 2 * CO2_KG_PER_PASSENGER_KM).toFixed(2)
      });
    });
  });

  it('measures a longer route as a longer distance', () => {
    expect(km(route('ec', 'wf'))).toBeGreaterThan(km(route('ec', 'hsr')));
  });

  it('prices per seat, never below ₹1, and scales with seats', () => {
    expect(priceFor(10, 8, 1).perSeat).toBe(80);
    expect(priceFor(10, 8, 2).base).toBe(160);
    expect(priceFor(0.01, 2, 1).perSeat).toBe(1);
  });

  it('estimates route fares using the same distance and pricing calculation as booking', () => {
    const estimate = estimateFare('ec', 'wf', 8, 2);
    expect(estimate.path[0]).toBe('ec');
    expect(estimate.path[estimate.path.length - 1]).toBe('wf');
    expect(estimate.distanceKm).toBe(km(estimate.path));
    expect(estimate.fare).toBe(priceFor(estimate.distanceKm, 8, 2).base);
    expect(estimate.fee).toBe(priceFor(estimate.distanceKm, 8, 2).fee);
  });
});

describe('reliability score', () => {
  const NOW = Date.now();
  const user = { createdAt: new Date(NOW - 90 * 864e5) };
  const onTimeRide = i => ({ status: 'completed', date: `2026-11-${10 + i}`, time: '09:00', startedAt: new Date(`2026-11-${10 + i}T09:00:00`) });

  it('shows "New" instead of a score when there is no activity yet', () => {
    const result = computeReliability({ user: { createdAt: new Date() } });
    expect(result.score).toBeNull();
    expect(result.tier).toBe('New');
  });

  it('skips signals with no data instead of penalising them', () => {
    const result = computeReliability({ user, driverRides: [onTimeRide(1), onTimeRide(2)] });
    expect(result.components.find(c => c.key === 'acceptance').value).toBeNull();
    expect(result.score).toBeGreaterThan(70);
  });

  it('rates punctual drivers above drivers who cancel after being booked', () => {
    const punctual = computeReliability({ user, driverRides: [onTimeRide(1), onTimeRide(2), onTimeRide(3)] });
    const flaky = computeReliability({
      user,
      driverRides: [onTimeRide(1), { status: 'cancelled', cancelledAfterBookings: true, date: '2026-11-20', time: '09:00' }, { status: 'cancelled', cancelledAfterBookings: true, date: '2026-11-21', time: '09:00' }],
    });
    expect(flaky.score).toBeLessThan(punctual.score);
    expect(flaky.stats.cancelledRides).toBe(2);
  });

  it('always stays between 0 and 100', () => {
    const awful = computeReliability({ user, driverRides: Array.from({ length: 5 }, () => ({ status: 'cancelled', cancelledAfterBookings: true, date: '2026-11-20', time: '09:00' })) });
    expect(awful.score).toBeGreaterThanOrEqual(0);
    expect(awful.score).toBeLessThanOrEqual(100);
  });
});
