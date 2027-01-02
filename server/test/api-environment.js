import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

const project = 'municipal-api-test-' + randomUUID();
const key = () => randomBytes(32).toString('hex');
const env = { ...process.env, TEST_DB_ROOT: key(), TEST_DB_APP: key() };
const server = createServer();
let origin, mailpit;

function compose(...args) {
  return execFileSync('docker', ['compose', '-p', project, '-f', 'compose.integration.yaml', ...args], {
    cwd: import.meta.dirname, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
  }).trim();
}

function port(service, internal) {
  const binding = compose('port', service, String(internal));
  assert.match(binding, /^127\.0\.0\.1:\d+$/);
  return binding.split(':')[1];
}

export async function startApi() {
  compose('up', '--detach', '--wait', '--wait-timeout', '90');
  mailpit = 'http://127.0.0.1:' + port('mailpit', 8025) + '/api/v1';
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  const config = readConfig({
    NODE_ENV: 'test', CLIENT_ORIGIN: origin, JWT_SECRET: key(), REFRESH_SECRET: key(),
    MONGO_URI: 'mongodb://portal:' + env.TEST_DB_APP + '@127.0.0.1:' + port('mongo', 27017) + '/municipal',
    SMTP_HOST: '127.0.0.1', SMTP_PORT: port('mailpit', 1025), SMTP_FROM: 'portal@municipal.test'
  });
  const app = createApp(config);
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  server.on('request', app);
}

export async function stopApi() {
  try {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
  } finally {
    compose('down', '--volumes', '--timeout', '5');
  }
}

export async function api(method, path, status, { body, token, cookie, error } = {}) {
  const headers = { Origin: origin, 'X-Requested-With': 'MunicipalPortal' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(origin + '/api' + path, {
    method, headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
  assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status +
    (data?.error?.code ? ' (' + data.error.code + ')' : ''));
  if (error) {
    assert.equal(data.error.code, error);
    assert.ok(!data.accessToken);
  }
  const setCookie = response.headers.get('set-cookie') || '';
  return { data, setCookie, cookie: setCookie.split(';')[0] };
}

export async function confirmationToken(email) {
  async function read(path) {
    const response = await fetch(mailpit + path, { signal: AbortSignal.timeout(3000) });
    assert.equal(response.status, 200);
    return response.json();
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    const { messages } = await read('/messages');
    const message = messages.find(m => m.To.some(to => to.Address === email));
    if (message) {
      const { Text } = await read('/message/' + message.ID);
      const link = Text.split(/\s+/).find(word => word.startsWith(origin + '/verify#'));
      assert.ok(link, 'Expected a verification link for the test API');
      return new URL(link).hash.slice(1);
    }
    await sleep(100);
  }
  assert.fail('Mailpit never received the verification message');
}
