import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../src/models/User.js';
import Session from '../src/models/Session.js';
import { api, confirmationToken, startApi, stopApi } from './api-environment.js';

before(startApi);
after(stopApi);

const newPassword = () => randomBytes(24).toString('base64url');
const cookieValue = cookie => cookie.slice('refresh='.length);
const digest = value => createHash('sha256').update(value).digest('hex');
const signup = () => ({ name: 'Iva Petrova', email: randomUUID() + '@example.test', password: newPassword() });

// Outside the registration tests, give each scenario its own verified account.
async function account(role = 'citizen') {
  const { name, email, password } = signup();
  const user = await User.create({ name, email, role, verified: true, passwordHash: await bcrypt.hash(password, 12) });
  return { credentials: { email, password }, profile: { id: user.id, name, email, role } };
}

async function login(credentials) {
  const { data, cookie, setCookie } = await api('POST', '/auth/login', 200, { body: credentials });
  assert.ok(cookie.startsWith('refresh=') && cookieValue(cookie));
  assert.ok(setCookie.includes('HttpOnly') && setCookie.includes('SameSite=Strict') && setCookie.includes('Path=/api/auth'));
  assert.ok(!JSON.stringify(data).includes(cookieValue(cookie)));
  return { token: data.accessToken, id: data.sessionId, cookie, user: data.user };
}

async function assertRevoked({ token, cookie }) {
  await api('GET', '/auth/me', 401, { token, error: 'SESSION_INVALID' });
  // Replay the saved cookie even though a browser would have removed it.
  const result = await api('POST', '/auth/refresh', 401, { cookie, error: 'SESSION_INVALID' });
  assert.ok(!result.cookie || result.cookie === 'refresh=');
}

test('registration persists a pending citizen, verifies by email, and enables Bearer access by ID', async () => {
  const { email, name, password } = signup();
  const credentials = { email, password };
  const registration = await api('POST', '/auth/register', 202, {
    body: { name, email: ' ' + email.toUpperCase() + ' ', password }
  });
  assert.equal(registration.data, null);
  assert.equal(registration.cookie, '');
  const stored = await User.collection.findOne({ email });
  assert.ok(stored);
  assert.equal(stored.name, name);
  assert.equal(stored.role, 'citizen');
  assert.equal(stored.verified, false);
  assert.ok(stored.pendingUntil > new Date());
  assert.ok(!('password' in stored) && await bcrypt.compare(password, stored.passwordHash));
  await api('POST', '/auth/login', 401, { body: credentials, error: 'INVALID_CREDENTIALS' });

  const token = await confirmationToken(email);
  assert.ok(stored.verificationHash === digest(token));
  const activation = { token, password };
  await api('POST', '/auth/verify', 200, { body: activation });
  await api('POST', '/auth/verify', 401, { body: activation, error: 'INVALID_CREDENTIALS' });
  const activated = await User.collection.findOne({ _id: stored._id });
  assert.equal(activated.verified, true);
  assert.ok(!('verificationHash' in activated) && !('pendingUntil' in activated));

  const session = await login(credentials);
  const profile = { id: stored._id.toString(), name, email, role: 'citizen' };
  const claims = jwt.decode(session.token);
  assert.equal(claims.sub, profile.id);
  assert.equal(claims.sid, session.id);
  assert.equal(claims.exp - claims.iat, 300);
  assert.deepEqual(session.user, profile);
  const auth = { token: session.token };
  assert.deepEqual((await api('GET', '/auth/me', 200, auth)).data, profile);
  assert.deepEqual((await api('GET', '/users/' + profile.id, 200, auth)).data, profile);
  await api('GET', '/users/' + profile.id, 401, { cookie: session.cookie, error: 'SESSION_INVALID' });

  await api('POST', '/auth/register', 202, { body: { name: 'Other Name', email, password: newPassword() } });
  assert.equal(await User.countDocuments({ email }), 1);
  const same = await User.collection.findOne({ email });
  assert.ok(same.verified && same.name === name && same.passwordHash === stored.passwordHash);
});

test('registration rejects a weak password and a caller-supplied role without creating accounts', async () => {
  const user = signup();
  await api('POST', '/auth/register', 400, { body: { ...user, password: 'short' }, error: 'WEAK_PASSWORD' });
  await api('POST', '/auth/register', 400, { body: { ...user, role: 'admin' }, error: 'INVALID_INPUT' });
  assert.equal(await User.countDocuments({ email: user.email }), 0);
});

test('only an owner or admin can read a verified profile and only admins can list users', async () => {
  const owner = await account();
  const path = '/users/' + owner.profile.id;
  await api('GET', path, 401, { error: 'SESSION_INVALID' });
  await api('POST', '/auth/login', 401, { body: { ...owner.credentials, password: newPassword() }, error: 'INVALID_CREDENTIALS' });
  for (const role of ['citizen', 'staff']) {
    const { token } = await login((await account(role)).credentials);
    await api('GET', path, 403, { token, error: 'FORBIDDEN' });
    await api('GET', '/users', 403, { token, error: 'FORBIDDEN' });
  }
  const { token } = await login((await account('admin')).credentials);
  assert.deepEqual((await api('GET', path, 200, { token })).data, owner.profile);
  const list = await api('GET', '/users?q=' + encodeURIComponent(owner.profile.email), 200, { token });
  assert.deepEqual(list.data.items, [owner.profile]);
  await api('GET', '/users/invalid', 400, { token, error: 'VALIDATION_ERROR' });
  await api('GET', '/users/000000000000000000000000', 404, { token, error: 'NOT_FOUND' });
  const pending = signup();
  await api('POST', '/auth/register', 202, { body: pending });
  const { id } = await User.findOne({ email: pending.email });
  await api('GET', '/users/' + id, 404, { token, error: 'NOT_FOUND' });
});

test('refresh rotates the stored digest and JWT, and reuse revokes the replacement too', async () => {
  const { credentials, profile } = await account();
  const first = await login(credentials);
  const stored = await Session.collection.findOne({ _id: first.id });
  assert.equal(stored.user.toString(), profile.id);
  assert.ok(stored.tokenHash === digest(cookieValue(first.cookie)));
  assert.ok(!JSON.stringify(stored).includes(cookieValue(first.cookie)));
  const next = await api('POST', '/auth/refresh', 200, { cookie: first.cookie });
  assert.ok(next.cookie.startsWith('refresh=') && next.cookie !== first.cookie);
  assert.ok(next.data.accessToken !== first.token);
  assert.equal(next.data.sessionId, first.id);
  const rotated = await Session.collection.findOne({ _id: first.id });
  assert.ok(rotated.tokenHash === digest(cookieValue(next.cookie)));
  assert.deepEqual(rotated.expiresAt, stored.expiresAt);
  const token = next.data.accessToken;
  assert.deepEqual((await api('GET', '/users/' + profile.id, 200, { token })).data, profile);
  await api('POST', '/auth/refresh', 401, { cookie: first.cookie, error: 'SESSION_INVALID' });
  await assertRevoked({ token, cookie: next.cookie });
});

test('revoking a device blocks its JWT and refresh cookie while the other device stays active', async () => {
  const { credentials } = await account();
  const current = await login(credentials);
  const other = await login(credentials);
  const auth = { token: current.token };
  const sessions = (await api('GET', '/auth/sessions', 200, auth)).data;
  assert.equal(sessions.length, 2);
  assert.equal(sessions.find(s => s.current).id, current.id);
  const path = '/auth/sessions/' + other.id;
  await api('DELETE', path, 204, auth);
  await api('DELETE', path, 204, auth);
  assert.ok((await Session.findById(other.id)).revokedAt instanceof Date);
  await assertRevoked(other);
  await api('GET', '/users/' + other.user.id, 401, { token: other.token, error: 'SESSION_INVALID' });
  assert.deepEqual((await api('GET', '/auth/sessions', 200, auth)).data.map(s => s.id), [current.id]);
  await api('POST', '/auth/refresh', 200, { cookie: current.cookie });
});

test('an unrelated account cannot revoke another user’s device', async () => {
  const owner = await login((await account()).credentials);
  const other = await login((await account()).credentials);
  await api('DELETE', '/auth/sessions/' + owner.id, 204, { token: other.token });
  await api('GET', '/auth/me', 200, { token: owner.token });
  await api('POST', '/auth/refresh', 200, { cookie: owner.cookie });
});

test('logout clears the browser cookie and rejects a saved copy server-side', async () => {
  const session = await login((await account()).credentials);
  const logout = await api('POST', '/auth/logout', 204, { cookie: session.cookie });
  assert.ok(logout.cookie === 'refresh=');
  await assertRevoked(session);
});

test('revoke-all blocks every old session but allows a fresh login', async () => {
  const { credentials } = await account();
  const a = await login(credentials);
  const b = await login(credentials);
  await api('POST', '/auth/revoke', 204, { token: a.token });
  await assertRevoked(a);
  await assertRevoked(b);
  const fresh = await login(credentials);
  const sessions = await api('GET', '/auth/sessions', 200, { token: fresh.token });
  assert.deepEqual(sessions.data.map(s => s.id), [fresh.id]);
});

test('a session past its database deadline cannot authorize or refresh', async () => {
  const session = await login((await account()).credentials);
  await Session.updateOne({ _id: session.id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  await assertRevoked(session);
});

test('admin role change invalidates prior sessions and the next login reflects the new role', async () => {
  const admin = await account('admin');
  const target = await account();
  const actor = await login(admin.credentials);
  const old = await login(target.credentials);
  const path = '/users/' + target.profile.id + '/role';
  await api('PATCH', path, 403, { token: actor.token, body: { role: 'staff', password: newPassword() }, error: 'REAUTH_FAILED' });
  await api('GET', '/auth/me', 200, { token: old.token });
  const changed = await api('PATCH', path, 200, { token: actor.token, body: { role: 'staff', password: admin.credentials.password } });
  assert.deepEqual(changed.data, { ...target.profile, role: 'staff' });
  await assertRevoked(old);
  const staff = await login(target.credentials);
  assert.equal(staff.user.role, 'staff');
  await api('GET', '/properties?scope=staff', 200, { token: staff.token });
  await api('GET', '/users', 403, { token: staff.token, error: 'FORBIDDEN' });
});
