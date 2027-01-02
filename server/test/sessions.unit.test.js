import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from '../src/models/User.js';
import Session from '../src/models/Session.js';
import { createSessions, digest } from '../src/services/sessions.js';

const config = { CLIENT_ORIGIN: 'https://portal.example.org', JWT_SECRET: randomBytes(32).toString('hex'),
  REFRESH_SECRET: randomBytes(32).toString('hex') };
const user = new User({ name: 'Ana', email: 'ana@example.org', verified: true, authVersion: 4 });
const service = createSessions(config);
async function issued(t) {
  let stored;
  t.mock.method(Session, 'create', async data => {
    stored = new Session(data);
    return stored;
  });
  const res = { cookie: t.mock.fn(), clearCookie: t.mock.fn() };
  const result = await service.login(res, user);
  const [name, raw, options] = res.cookie.mock.calls[0].arguments;
  return { res, stored, result, raw, options, req: { cookies: { [name]: raw } } };
}

test('JWT is scoped to five minutes, DB contains only a digest, cookie is host-only', async t => {
  const { stored, result, raw, options, req } = await issued(t);
  const claims = jwt.verify(result.accessToken, config.JWT_SECRET, { algorithms:['HS256'], audience:'municipal-api', issuer:'municipal-property-platform' });
  assert.equal(claims.exp - claims.iat, 300);
  assert.equal(claims.sid, stored.id);
  assert.equal(claims.sub, user.id);
  assert.equal(stored.tokenHash, digest(raw));
  assert.equal(stored.version, 4);
  assert.equal(JSON.stringify(result).includes(raw), false);
  assert.equal(req.cookies['__Host-refresh'], raw);
  assert.deepEqual(options, { secure: true, sameSite: 'strict', httpOnly: true, path: '/', expires: stored.expiresAt });
});
test('rotation uses a conditional write and preserves the absolute deadline', async t => {
  const { stored, res, req, raw } = await issued(t);
  const rotate = t.mock.method(Session, 'findOneAndUpdate', async () => stored);
  t.mock.method(User, 'findOne', async () => user);
  await service.refresh(req, res);
  const [filter, update] = rotate.mock.calls[0].arguments;
  const [, next, options] = res.cookie.mock.calls[1].arguments;
  assert.equal(filter.tokenHash, digest(raw));
  assert.equal(filter.revokedAt, null);
  assert.ok(filter.expiresAt.$gt instanceof Date);
  assert.notEqual(next, raw);
  assert.equal(update.$set.tokenHash, digest(next));
  assert.equal(+options.expires, +stored.expiresAt);
});
test('valid replay invalidates the whole session, fabricated cookie never does', async t => {
  const { req, raw, res, stored } = await issued(t);
  t.mock.method(Session, 'findOneAndUpdate', async () => null);
  const revoke = t.mock.method(Session, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(console, 'warn', () => {});
  await assert.rejects(service.refresh(req, res), { status: 401 });
  assert.equal(revoke.mock.calls[0].arguments[0]._id, stored.id);
  req.cookies['__Host-refresh'] = randomUUID() + raw.slice(36);
  await assert.rejects(service.refresh(req, res), { status: 401 });
  assert.equal(revoke.mock.callCount(), 1);
  assert.equal(res.clearCookie.mock.callCount(), 1);
});
test('a revoked session or changed role invalidates an otherwise valid JWT', async t => {
  const { stored, result } = await issued(t);
  const req = { get: () => 'Bearer ' + result.accessToken };
  const read = t.mock.method(Session, 'findOne', async () => null);
  await assert.rejects(service.authenticate(req), { status: 401 });
  read.mock.mockImplementation(async () => stored);
  const find = t.mock.method(User, 'findOne', async () => null);
  await assert.rejects(service.authenticate(req), { status: 401 });
  assert.equal(find.mock.calls[0].arguments[0].authVersion, 4);
  assert.equal(find.mock.calls[0].arguments[0].verified, true);
});
test('an expired or foreign JWT is rejected before accessing storage', async t => {
  const read = t.mock.method(Session, 'findOne', async () => null);
  for (const [expiresIn, audience] of [[-1,'municipal-api'], [300,'foreign']]) {
    const token = jwt.sign({ sid: randomUUID() }, config.JWT_SECRET,
      { issuer:'municipal-property-platform', subject:user.id, audience, expiresIn });
    await assert.rejects(service.authenticate({ get: () => 'Bearer ' + token }), { status: 401 });
  }
  assert.equal(read.mock.callCount(), 0);
});
test('targeted revoke is scoped to the caller, global sign-out increments only their version', async t => {
  const id = randomUUID();
  const req = { user, sessionId: randomUUID() };
  const res = { clearCookie: t.mock.fn() };
  const revoke = t.mock.method(Session, 'updateOne', async () => ({}));
  const invalidate = t.mock.method(User, 'updateOne', async () => ({}));
  await service.revoke(req, res, id);
  const [filter] = revoke.mock.calls[0].arguments;
  assert.equal(filter._id, id);
  assert.equal(filter.user, user.id);
  assert.equal(res.clearCookie.mock.callCount(), 0);
  await service.revokeAll(req, res);
  assert.deepEqual(invalidate.mock.calls[0].arguments, [{ _id: user.id }, { $inc: { authVersion: 1 } }]);
  assert.equal(res.clearCookie.mock.callCount(), 1);
});
