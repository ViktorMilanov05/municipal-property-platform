import { HttpError } from '../services/catalogValidation.js';

export function catalogErrorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  if (err.name === 'MulterError') {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: { code: err.code, message: status === 413 ? 'File is too large (maximum 10 MB).' : 'Invalid upload. Use the file field.' } });
  }
  if (err.code === 11000) return res.status(409).json({ error: { code: 'DUPLICATE', message: 'A record with this name already exists.' } });
  if (err.name === 'ValidationError' || err.name === 'CastError' || err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid data.' } });
  }
  if (err.name === 'VersionError') return res.status(409).json({ error: { code: 'CONFLICT', message: 'The record has changed. Refresh and try again.' } });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: 'Request is too large.' } });
  if (err.status === 415) return res.status(415).json({ error: { code: 'UNSUPPORTED', message: 'Unsupported encoding.' } });
  if (err instanceof URIError) return res.status(400).json({ error: { code: 'INVALID_URL', message: 'Invalid URL.' } });
  console.error(JSON.stringify({ event: 'request_error', requestId: req.id, type: err.name }));
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'An internal server error occurred.' } });
}
