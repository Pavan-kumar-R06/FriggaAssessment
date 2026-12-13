/* JSON error responses for the whole API, so clients never receive an HTML page or a stack trace. */

function apiNotFound(req, res) {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl.split('?')[0]}` });
}

// Express recognises error middleware by its four arguments, so `next` must stay in the signature.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large.' });
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return res.status(400).json({ error: (first && first.message) || 'Validation failed.' });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: `Invalid value for ${err.path}.` });
  if (err.code === 11000) return res.status(409).json({ error: 'This record already exists.' });

  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
}

module.exports = { apiNotFound, errorHandler };
