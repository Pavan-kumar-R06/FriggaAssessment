const express = require('express');
const wallet = require('../services/wallet');
const WalletTxn = require('../models/WalletTxn');
const { requireAdmin } = require('../middleware/auth');
const { validateDateRange } = require('../services/validation');
const router = express.Router();

function transactionDateFilter(from, to) {
  const validationError = validateDateRange(from, to);
  if (validationError) return { error: validationError };
  const createdAt = {};
  if (from !== undefined) createdAt.$gte = new Date(`${from}T00:00:00.000Z`);
  if (to !== undefined) {
    const end = new Date(`${to}T00:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    createdAt.$lt = end;
  }
  return { filter: Object.keys(createdAt).length ? { createdAt } : {} };
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvDate(value) {
  return value instanceof Date ? value.toISOString() : '';
}

router.get('/wallet', async (req, res) => {
  try { const [sum, settings] = await Promise.all([wallet.summary(req.user.id), wallet.getSettings()]); res.json({ ...sum, settings, goodwillCredit: wallet.GOODWILL_CREDIT, lateCancelMinutes: wallet.LATE_CANCEL_MINUTES }); }
  catch (e) { res.status(500).json({ error: 'Failed to load wallet.' }); }
});

router.get('/wallet/summary', async (req, res) => {
  const { from, to } = req.query;
  const range = transactionDateFilter(from, to);
  if (range.error) return res.status(400).json({ error: range.error });
  try {
    const rows = await WalletTxn.aggregate([
      { $match: { uid: String(req.user.id), ...range.filter } },
      {
        $group: {
          _id: '$type',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
          moneyIn: { $sum: { $cond: [{ $gt: ['$amount', 0] }, '$amount', 0] } },
          moneyOut: { $sum: { $cond: [{ $lt: ['$amount', 0] }, { $abs: '$amount' }, 0] } }
        }
      }
    ]);
    const types = Object.fromEntries(rows.map(row => [row._id, { total: row.total, count: row.count }]));
    res.json({
      from: from || null,
      to: to || null,
      types,
      moneyIn: rows.reduce((total, row) => total + row.moneyIn, 0),
      moneyOut: rows.reduce((total, row) => total + row.moneyOut, 0)
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to summarize wallet transactions.' });
  }
});

router.get('/wallet/statement.csv', async (req, res) => {
  const { from, to } = req.query;
  const range = transactionDateFilter(from, to);
  if (range.error) return res.status(400).json({ error: range.error });
  try {
    const transactions = await WalletTxn.find({ uid: String(req.user.id), ...range.filter }).sort({ createdAt: 1, _id: 1 }).lean();
    const columns = ['transactionId', 'date', 'type', 'amount', 'balanceAfter', 'rideId', 'bookingId', 'journeyId', 'note'];
    const rows = transactions.map(txn => [
      txn._id, csvDate(txn.createdAt), txn.type, txn.amount, txn.balanceAfter,
      txn.rideId, txn.bookingId, txn.journeyId, txn.note
    ]);
    const csv = [columns, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
    res
      .type('text/csv')
      .set('Content-Disposition', 'attachment; filename="urbanride-wallet-statement.csv"')
      .send(csv);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export wallet statement.' });
  }
});

/* Simulated top-up: there is no payment gateway wired in, so this only records a ledger entry. */
router.post('/wallet/topup', async (req, res) => {
  try {
    const amount = Math.round(Number(req.body.amount));
    if (!Number.isFinite(amount) || amount < 50 || amount > 10000) return res.status(400).json({ error: 'Top-up must be between ₹50 and ₹10,000.' });
    await wallet.post({ uid: req.user.id, type: 'topup', amount, note: 'Wallet top-up (simulated payment)' });
    res.status(201).json(await wallet.summary(req.user.id));
  } catch (e) { res.status(500).json({ error: 'Top-up failed.' }); }
});

router.get('/wallet/settings', async (req, res) => res.json(await wallet.getSettings()));
router.put('/wallet/settings', requireAdmin, async (req, res) => {
  if (!['start', 'end'].includes(req.body.mode)) return res.status(400).json({ error: 'Mode must be "start" or "end".' });
  res.json(await wallet.setMode(req.body.mode));
});

/* Platform-wide accounting for the admin dashboard */
router.get('/wallet/platform', requireAdmin, async (req, res) => {
  try {
    const rows = await WalletTxn.aggregate([{ $match: { uid: { $ne: 'platform' } } }, { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } }]);
    const by = Object.fromEntries(rows.map(r => [r._id, r]));
    const sum = t => (by[t] ? by[t].total : 0);
    res.json({
      topups: sum('topup'), held: -sum('ride_hold'), paidAtEnd: -sum('ride_payment'), driverEarnings: sum('earning') + sum('cancellation_compensation'),
      refunds: sum('refund'), creditsIssued: sum('credit'), lateFees: -sum('cancellation_fee'), serviceFees: -sum('service_fee'), platformFees: sum('platform_fee'), transactions: rows.reduce((a, r) => a + r.count, 0),
      recent: (await WalletTxn.find().sort({ createdAt: -1 }).limit(10).lean()).map(t => ({ ...t, id: String(t._id), _id: String(t._id) }))
    });
  } catch (e) { res.status(500).json({ error: 'Failed to load platform ledger.' }); }
});
module.exports = router;
