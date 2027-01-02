import test from 'node:test';
import assert from 'node:assert/strict';
import { districtFromSearch } from '../src/components/catalogLabels.js';
import { request, signIn, url } from '../src/api/client.js';

test('query builder encodes values without injecting extra filters', () => {
  assert.equal(url('/properties', { q:'a&scope=staff', empty:'', page:2 }), '/api/properties?q=a%26scope%3Dstaff&page=2');
});
test('concurrent 401s share one refresh and retry with the new token', async t => {
  let rotations = 0;
  t.mock.method(globalThis, 'fetch', async (path, { headers }) => {
    if (path === '/api/auth/login') return Response.json({ sessionId:'A', accessToken:'old' });
    if (path === '/api/auth/refresh') {
      rotations++;
      return Response.json({ sessionId:'A', accessToken:'new' });
    }
    if (headers.Authorization === 'Bearer old') return Response.json({ error:{ code:'SESSION_INVALID' } }, { status:401 });
    return Response.json(headers.Authorization);
  });
  await signIn('login', {});
  assert.deepEqual(await Promise.all([request('/users'), request('/users')]), ['Bearer new','Bearer new']);
  assert.equal(rotations, 1);
});
test('a write is never retried under a different session', async t => {
  let writes = 0;
  t.mock.method(globalThis, 'fetch', async (path, { headers }) => {
    if (path === '/api/auth/login') return Response.json({ sessionId:'A', accessToken:'old' });
    if (path === '/api/auth/refresh') return Response.json({ sessionId:'B', accessToken:'other' });
    writes++;
    assert.equal(headers['X-Requested-With'], 'MunicipalPortal');
    return Response.json({ error:{ code:'SESSION_INVALID' } }, { status:401 });
  });
  await signIn('login', {});
  await assert.rejects(request('/properties', { method:'POST', body:{} }), { status:401 });
  assert.equal(writes, 1);
});

test('district links accept one known district and ignore unrelated filters', () => {
  for (const name of ['City Center', 'Oborishte', 'Lozenets']) {
    assert.equal(districtFromSearch(new URLSearchParams({ district: name, scope: 'staff' })), name);
  }
  for (const query of ['', 'district=unknown', 'district=Lozenets&district=Oborishte', 'district[$ne]=']) {
    assert.equal(districtFromSearch(new URLSearchParams(query)), '');
  }
});
