/* Input validation helpers. Each function returns an error message (string) or null when the input is valid.
   They are pure functions (no database, no HTTP), so they are easy to unit test. */
const { CITY_GEO, edgeKey, E } = require('./city-graph');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REPEAT_OPTIONS = ['Once', 'Weekdays', 'Daily'];

const RATE_MIN = 1;
const RATE_MAX = 50;      // ₹ per km. The app's own form allows 2 to 20; the server is deliberately more tolerant.
const NOTE_MAX = 300;
const NAME_MIN = 2;
const NAME_MAX = 60;

const VALID_EDGES = new Set(E.map(([a, b]) => edgeKey(a, b)));
const isPlainString = value => typeof value === 'string';

const isValidEmail = email => isPlainString(email) && email.length <= 254 && EMAIL_RE.test(email.trim());

/* A real calendar date in YYYY-MM-DD form ("2026-02-31" is rejected). */
function isValidDate(value) {
  if (!isPlainString(value) || !DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateDateRange(from, to, maxDays = 366) {
  if (from !== undefined && !isValidDate(from)) return 'From date must be a real date in YYYY-MM-DD format.';
  if (to !== undefined && !isValidDate(to)) return 'To date must be a real date in YYYY-MM-DD format.';
  if (from !== undefined && to !== undefined) {
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000;
    if (days < 0) return 'From date must not be after to date.';
    if (days > maxDays) return `Date range must not exceed ${maxDays} days.`;
  }
  return null;
}

function validateRegistration({ name, email, password } = {}) {
  if (!isPlainString(name) || !isPlainString(email) || !isPlainString(password) || !name.trim() || !email.trim() || !password) {
    return 'Name, email, and password are required.';
  }
  if (name.trim().length < NAME_MIN || name.trim().length > NAME_MAX) return `Name must be ${NAME_MIN} to ${NAME_MAX} characters.`;
  if (!isValidEmail(email)) return 'Enter a valid email address.';
  if (password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
    return 'Password must be at least 6 characters and no more than 72 UTF-8 bytes.';
  }
  return null;
}

/* Every hub must exist and each step must follow a real road of the city graph. */
function validatePath(path) {
  if (!Array.isArray(path) || path.length < 2 || path.length > 20) return 'Route must list between 2 and 20 stops.';
  if (!path.every(stop => isPlainString(stop) && CITY_GEO[stop])) return 'Route contains an unknown stop.';
  for (let i = 0; i < path.length - 1; i++) {
    if (!VALID_EDGES.has(edgeKey(path[i], path[i + 1]))) return 'Route stops must follow connected roads.';
  }
  return null;
}

function validateHubPair(from, to) {
  if (!isPlainString(from) || !CITY_GEO[from] || !isPlainString(to) || !CITY_GEO[to]) return 'From and to must be valid hubs.';
  if (from === to) return 'From and to must be different hubs.';
  return null;
}

function validateFareEstimate(from, to, rate, seats) {
  const hubError = validateHubPair(from, to);
  if (hubError) return hubError;
  const numericRate = Number(rate);
  if (!Number.isFinite(numericRate) || numericRate < RATE_MIN || numericRate > RATE_MAX) return `Rate must be between ₹${RATE_MIN} and ₹${RATE_MAX} per km.`;
  const numericSeats = Number(seats);
  if (!Number.isInteger(numericSeats) || numericSeats < 1 || numericSeats > 6) return 'Seats must be a whole number from 1 to 6.';
  return null;
}

/* `today` is injectable so tests do not depend on the real clock. Dates up to one day in the past are tolerated
   because the browser's "today" can differ from the server's across time zones. */
function validateRideInput(body = {}, today = new Date()) {
  const pathError = validatePath(body.path);
  if (pathError) return pathError;

  if (!isPlainString(body.time) || !TIME_RE.test(body.time)) return 'Departure time must look like 09:30 (24-hour).';
  if (!isValidDate(body.date)) return 'Date must be a real calendar date like 2026-12-25.';
  const oldest = new Date(today.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (body.date < oldest) return 'Date cannot be in the past.';

  if (body.rate !== undefined) {
    const rate = Number(body.rate);
    if (!Number.isFinite(rate) || rate < RATE_MIN || rate > RATE_MAX) return `Rate must be between ₹${RATE_MIN} and ₹${RATE_MAX} per km.`;
  }
  if (body.rep !== undefined && !REPEAT_OPTIONS.includes(body.rep)) return `Repeat must be one of: ${REPEAT_OPTIONS.join(', ')}.`;
  if (body.pf !== undefined && (!Array.isArray(body.pf) || body.pf.length > 10 || !body.pf.every(item => isPlainString(item) && item.length <= 20))) {
    return 'Preferences must be a short list of text values.';
  }
  if (body.note !== undefined && (!isPlainString(body.note) || body.note.length > NOTE_MAX)) return `Note must be text of at most ${NOTE_MAX} characters.`;
  return null;
}

/* Fields a driver may change while a ride is in progress: status, progress (0-1) and rating (1-5). */
function validateRideUpdate({ status, prog, rt } = {}) {
  const STATUSES = ['scheduled', 'boarding', 'active', 'completed', 'cancelled'];
  if (status !== undefined && !STATUSES.includes(status)) return 'Invalid ride status.';
  if (prog !== undefined && (typeof prog !== 'number' || !Number.isFinite(prog) || prog < 0 || prog > 1)) return 'Progress must be a number from 0 to 1.';
  if (rt !== undefined && (typeof rt !== 'number' || !Number.isFinite(rt) || rt < 1 || rt > 5)) return 'Rating must be a number from 1 to 5.';
  return null;
}

module.exports = { isValidEmail, isValidDate, validateDateRange, validateRegistration, validatePath, validateHubPair, validateFareEstimate, validateRideInput, validateRideUpdate, RATE_MIN, RATE_MAX };
