import { Router } from 'express';
import User, { publicUser } from '../models/User.js';
import { allow, limit } from '../middleware/security.js';
import { HttpError, requireId } from '../services/catalogValidation.js';
import { matches } from '../services/password.js';
import { changeRole, parse, userPage } from '../services/validation.js';

export function usersRouter(sessions) {
  const router = Router();
  router.get('/:id', allow(sessions.authenticate), getUser);
  router.use(allow(sessions.authenticate, 'admin'));
  router.get('/', async (req, res) => {
    const { q, page } = parse(userPage, req.query);
    const filter = { verified: true };
    if (q) {
      const search = new RegExp(q.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: search }, { email: search }];
    }
    const [items, total] = await Promise.all([
      User.find(filter).sort({ _id: -1 }).skip((page - 1) * 20).limit(20),
      User.countDocuments(filter)
    ]);
    res.json({ items: items.map(publicUser), total, page, totalPages: Math.ceil(total / 20) });
  });
  router.patch('/:id/role', limit(5, 15, { keyGenerator: req => req.user.id, skipSuccessfulRequests: true }),
    updateRole);
  return router;
}

export async function getUser(req, res) {
  const id = requireId(req.params.id).toLowerCase();
  if (id === req.user.id) return res.json(publicUser(req.user));
  if (req.user.role !== 'admin') throw new HttpError(403, 'Access denied.', 'FORBIDDEN');
  const user = await User.findOne({ _id: id, verified: true });
  if (!user) throw new HttpError(404, 'User not found.', 'NOT_FOUND');
  return res.json(publicUser(user));
}

export async function updateRole(req, res) {
  const id = requireId(req.params.id).toLowerCase();
  const { role, password } = parse(changeRole, req.body);
  if (id === req.user.id) throw new HttpError(403, 'You cannot change your own role.', 'SELF_CHANGE');
  const admin = await User.findOne({ _id: req.user.id, role: 'admin', authVersion: req.user.authVersion }).select('+passwordHash');
  if (!await matches(password, admin)) throw new HttpError(403, 'Incorrect administrator password.', 'REAUTH_FAILED');
  const target = await User.findOne({ _id: id, verified: true });
  if (!target) throw new HttpError(404, 'User not found.', 'NOT_FOUND');
  if (target.role === role) return res.json(publicUser(target));
  const updated = await User.findOneAndUpdate({ _id: id, authVersion: target.authVersion },
    { $set: { role }, $inc: { authVersion: 1 } }, { returnDocument: 'after', runValidators: true });
  if (!updated) throw new HttpError(409, 'Account changed. Reload and retry.', 'CONFLICT');
  console.info(JSON.stringify({ event: 'role_change', actor: admin.id, target: id,
    from: target.role, to: role, requestId: req.id, at: new Date() }));
  res.json(publicUser(updated));
}
