import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import Session from '../models/Session.js';
import User, { publicUser } from '../models/User.js';
import { sessionId } from './validation.js';
import { HttpError } from './catalogValidation.js';

const accessSeconds = 300;
const lifetime = 7 * 86400_000;
const audience = 'municipal-api';
const issuer = 'municipal-property-platform';
export const digest = value => createHash('sha256').update(value).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');
export const unauthorized = () => new HttpError(401, 'Please sign in again.', 'SESSION_INVALID');
const live = () => ({ revokedAt: null, expiresAt: { $gt: new Date() } });

export function createSessions(config) {
  const secure = config.CLIENT_ORIGIN.startsWith('https:');
  const cookie = secure ? '__Host-refresh' : 'refresh';
  const options = { httpOnly: true, secure, sameSite: 'strict', path: secure ? '/' : '/api/auth' };
  const clear = res => res.clearCookie(cookie, options);
  const mac = payload => createHmac('sha256', config.REFRESH_SECRET).update(payload).digest('base64url');
  function mint(id) {
    const payload = id + '.' + randomToken();
    return payload + '.' + mac(payload);
  }
  function identify(token) {
    if (typeof token !== 'string' || token.length !== 124) return null;
    const [id, secret, signature] = token.split('.');
    if (!sessionId.safeParse(id).success || !/^[\w-]{43}$/.test(secret) || !/^[\w-]{43}$/.test(signature)) return null;
    return timingSafeEqual(Buffer.from(signature), Buffer.from(mac(id + '.' + secret))) ? id : null;
  }
  function grant(res, user, session, raw) {
    const accessToken = jwt.sign({ sid: session.id }, config.JWT_SECRET, {
      algorithm: 'HS256', issuer, audience, subject: user.id, expiresIn: accessSeconds, jwtid: randomUUID()
    });
    res.cookie(cookie, raw, { ...options, expires: session.expiresAt });
    return { accessToken, expiresIn: accessSeconds, user: publicUser(user), sessionId: session.id };
  }
  async function login(res, user) {
    const id = randomUUID();
    const raw = mint(id);
    const session = await Session.create({
      _id: id, user: user.id, version: user.authVersion, tokenHash: digest(raw),
      expiresAt: new Date(Date.now() + lifetime)
    });
    return grant(res, user, session, raw);
  }
  async function refresh(req, res) {
    const previous = req.cookies[cookie];
    const id = identify(previous);
    if (!id) throw unauthorized();
    const raw = mint(id);
    const session = await Session.findOneAndUpdate(
      { _id: id, ...live(), tokenHash: digest(previous) },
      { $set: { tokenHash: digest(raw) } }, { returnDocument: 'after' }
    );
    if (!session) {
      // Only a valid MAC can invalidate a family. A guessed session id is harmless.
      const result = await Session.updateOne({ _id: id, ...live() }, { $set: { revokedAt: new Date() } });
      if (result.modifiedCount) console.warn(JSON.stringify({ event: 'refresh_reuse', requestId: req.id }));
      clear(res);
      throw unauthorized();
    }
    const user = await currentUser(session).catch(error => {
      if (error.code === 'SESSION_INVALID') clear(res);
      throw error;
    });
    return grant(res, user, session, raw);
  }
  async function currentUser(session) {
    if (!session) throw unauthorized();
    const user = await User.findOne({ _id: session.user, authVersion: session.version, verified: true });
    if (!user) throw unauthorized();
    return user;
  }
  function verify(token) {
    try {
      return jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], issuer, audience, maxAge: accessSeconds });
    } catch { throw unauthorized(); }
  }
  async function authenticate(req) {
    const match = /^Bearer ([\w.-]+)$/.exec(req.get('Authorization') ?? '');
    if (!match) throw unauthorized();
    const { sub, sid } = verify(match[1]);
    const session = await Session.findOne({ _id: sid, user: sub, ...live() });
    req.user = await currentUser(session);
    req.sessionId = sid;
  }
  async function logout(req, res) {
    const id = identify(req.cookies[cookie]);
    if (id) await Session.updateOne({ _id: id, ...live() }, { $set: { revokedAt: new Date() } });
    clear(res);
  }
  async function list(req) {
    const sessions = await Session.find({ user: req.user.id, version: req.user.authVersion, ...live() })
      .sort({ updatedAt: -1 }).select('createdAt updatedAt expiresAt');
    return sessions.map(({ id, createdAt, updatedAt, expiresAt }) => ({
      id, createdAt, updatedAt, expiresAt, current: id === req.sessionId
    }));
  }
  async function revoke(req, res, id) {
    await Session.updateOne({ _id: id, user: req.user.id, ...live() }, { $set: { revokedAt: new Date() } });
    if (id === req.sessionId) clear(res);
  }
  async function revokeAll(req, res) {
    await User.updateOne({ _id: req.user.id }, { $inc: { authVersion: 1 } });
    clear(res);
  }
  return { login, refresh, authenticate, logout, list, revoke, revokeAll };
}
