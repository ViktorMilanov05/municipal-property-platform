import { rateLimit } from 'express-rate-limit';
import { HttpError } from '../services/catalogValidation.js';

export function limit(max, minutes = 1, options = {}) {
  return rateLimit({
    limit: max, windowMs: minutes * 60_000, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
    ...options
  });
}

export function allow(authenticate, ...roles) {
  return async (req, res, next) => {
    try {
      await authenticate(req);
      if (roles.length && !roles.includes(req.user.role)) throw new HttpError(403, 'Access denied.', 'FORBIDDEN');
    } catch (error) { return next(error); }
    next();
  };
}

export function browserPolicy(origin) {
  return (req, res, next) => {
    const source = req.get('Origin');
    const write = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if ((source && source !== origin) || (write && req.get('X-Requested-With') !== 'MunicipalPortal')) {
      throw new HttpError(403, 'Request blocked.', 'ORIGIN_DENIED');
    }
    res.set('Cache-Control', 'no-store');
    next();
  };
}
