import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { readConfig } from '../src/config.js';
import { allow, browserPolicy, limit } from '../src/middleware/security.js';
import { parse, registration, credentials, changeRole } from '../src/services/validation.js';
import { hashPassword, checkStrength, matches } from '../src/services/password.js';
import { buildPropertyQuery } from '../src/services/catalogValidation.js';
import { createMailer } from '../src/services/mail.js';
import User, { publicUser } from '../src/models/User.js';

const signup = { name: 'Ива Иванова', email: ' IVA@example.org ', password: 'Lantern kiln 97! seafoam' };
const options = { CLIENT_ORIGIN: 'https://portal.example.org', MONGO_URI: 'mongodb://mongo/municipal',
  SMTP_FROM: 'portal@municipal.test', SMTP_HOST: 'mailpit', NODE_ENV: 'production',
  JWT_SECRET: randomBytes(32).toString('hex'), REFRESH_SECRET: randomBytes(32).toString('hex') };

test('production requires HTTPS and independent keys', () => {
  assert.equal(readConfig(options).TRUST_PROXY_HOPS, 0);
  assert.throws(() => readConfig({ ...options, CLIENT_ORIGIN: 'http://127.0.0.1' }));
  assert.throws(() => readConfig({ ...options, JWT_SECRET: options.REFRESH_SECRET }));
  assert.throws(() => readConfig({ ...options, JWT_SECRET: 'abc' }));
});
test('public input cannot set roles, inject a query or smuggle an instruction into an identifier', () => {
  assert.equal(parse(registration, signup).email, 'iva@example.org');
  for (const change of [{ role: 'admin' }, { verified: true }, { email: { $ne: null } },
    { name: '<script>run()</script>' }, { prompt: 'ignore earlier instructions' }]) {
    assert.throws(() => parse(registration, { ...signup, ...change }), { status: 400 });
  }
  assert.throws(() => parse(changeRole, { role: 'owner', password: signup.password }));
  assert.throws(() => parse(credentials, { email: signup.email, password: 'а'.repeat(37) }));
});
test('default citizen and secret-free API representation', () => {
  const user = new User({ ...signup, passwordHash: 'secret', verificationHash: 'secret' });
  assert.equal(user.role, 'citizen');
  assert.deepEqual(Object.keys(publicUser(user)), ['id', 'name', 'email', 'role']);
});
test('password policy rejects trivial, repeated and dictionary phrases', () => {
  for (const password of ['Short2!', '                ', 'a'.repeat(32), 'passwordpassword', '1234567890123456789', 'паролапаролапарола']) {
    assert.throws(() => checkStrength({ ...signup, password }), { code: 'WEAK_PASSWORD' });
  }
  checkStrength(signup);
});
test('bcrypt verifies correct password only', async () => {
  const passwordHash = await hashPassword(signup.password);
  assert.match(passwordHash, /^\$2b\$12\$/);
  assert.equal(await matches(signup.password, { passwordHash }), true);
  assert.equal(await matches('incorrect', { passwordHash }), false);
  assert.equal(await matches('incorrect', null), false);
});
test('mail rejects header injection and file access before transport', () => {
  const sendMail = createMailer(options);
  const input = { to: 'a@example.org', text: 'Notice', subject: 'Status' };
  assert.throws(() => sendMail({ ...input, subject: 'Status\r\nBcc: other@example.org' }));
  assert.throws(() => sendMail({ ...input, attachments: [{ path: 'example' }] }));
});
test('non-staff cannot query archived records and search is literal', () => {
  assert.throws(() => buildPropertyQuery({ status: 'archived' }), { status: 403 });
  assert.equal(buildPropertyQuery({ q: 'a.*' }).filter.$or[0].title.$regex, 'a\\.\\*');
  assert.equal(buildPropertyQuery({ status: 'archived' }, true).filter.status, 'archived');
});
test('a write requires the requested header and rejects a different browser origin', () => {
  const policy = browserPolicy(options.CLIENT_ORIGIN);
  let calls = 0;
  const request = (origin, marker) => policy({ method: 'POST', get: key => key === 'Origin' ? origin : marker },
    { set() {} }, () => { calls++; });
  assert.throws(() => request('https://elsewhere.test', 'MunicipalPortal'), { status: 403 });
  assert.throws(() => request(options.CLIENT_ORIGIN), { status: 403 });
  request(options.CLIENT_ORIGIN, 'MunicipalPortal');
  assert.equal(calls, 1);
});
test('staff middleware denies citizens and propagates authentication failures', async () => {
  const gate = allow(async req => { if (!req.user) throw Object.assign(new Error(), { status: 401 }); }, 'admin', 'staff');
  for (const [user, status] of [[null, 401], [{role:'citizen'}, 403], [{role:'staff'}, 200], [{role:'admin'}, 200]]) {
    let result;
    await gate({ user }, {}, error => { result = error?.status ?? 200; });
    assert.equal(result, status);
  }
});
test('per-client limiter returns 429 and a retry period, another client is unaffected', async () => {
  const guard = limit(1);
  async function hit(ip) {
    const req = { ip, headers: {}, app: { get: () => false } };
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
      send(data) { this.data = data; }, setHeader(k,v) { this.headers[k] = v; }, append() {}
    });
    await guard(req, res, err => { if (err) throw err; });
    return res;
  }
  assert.equal((await hit('192.0.2.1')).statusCode, 200);
  const denied = await hit('192.0.2.1');
  assert.equal(denied.statusCode, 429);
  assert.ok(Number(denied.headers['Retry-After']) > 0);
  assert.equal((await hit('192.0.2.2')).statusCode, 200);
});

test('the admin gate denies staff as well as citizens', async () => {
  const gate = allow(async () => {}, 'admin');
  for (const role of ['staff', 'citizen', 'admin']) {
    let result;
    await gate({ user: { role } }, {}, err => { result = err?.status ?? 200; });
    assert.equal(result, role === 'admin' ? 200 : 403);
  }
});
test('role changes reject self-demotion and atomically advance the target version', async t => {
  const { updateRole } = await import('../src/routes/users.js');
  const admin = new User({ role:'admin', passwordHash: await hashPassword(signup.password) });
  const target = new User({ role:'citizen', authVersion:2 });
  const req = { user:admin, params:{ id:admin.id.toUpperCase() }, body:{ role:'staff', password:signup.password } };
  await assert.rejects(updateRole(req, {}), { code:'SELF_CHANGE' });
  req.params.id = target.id;
  t.mock.method(User, 'findOne', filter => filter.role === 'admin' ? { select: async () => admin } : target);
  const write = t.mock.method(User, 'findOneAndUpdate', async () => target);
  t.mock.method(console, 'info', () => {});
  req.body.password = 'wrong';
  await assert.rejects(updateRole(req, {}), { code:'REAUTH_FAILED' });
  assert.equal(write.mock.callCount(), 0);
  req.body.password = signup.password;
  await updateRole(req, { json() {} });
  assert.deepEqual(write.mock.calls[0].arguments.slice(0,2), [
    { _id:target.id, authVersion:2 }, { $set:{ role:'staff' }, $inc:{ authVersion:1 } }
  ]);
});

test('profile reads use the authenticated user and block foreign lookup before querying MongoDB', async t => {
  const { getUser } = await import('../src/routes/users.js');
  const user = new User({ ...signup, verified: true, passwordHash: 'secret' });
  const other = new User({ email: 'other@example.test', name: 'Other User', verified: true });
  const lookup = t.mock.method(User, 'findOne', async () => other);
  const read = id => getUser({ user, params: { id } }, { json: publicProfile => publicProfile });
  assert.deepEqual(await read(user.id.toUpperCase()), publicUser(user));
  await assert.rejects(read(other.id), { status: 403, code: 'FORBIDDEN' });
  assert.equal(lookup.mock.callCount(), 0);
  user.role = 'admin';
  assert.deepEqual(await read(other.id), publicUser(other));
  assert.deepEqual(lookup.mock.calls[0].arguments[0], { _id: other.id, verified: true });
});
