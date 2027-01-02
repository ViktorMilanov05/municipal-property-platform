import test from 'node:test';
import assert from 'node:assert/strict';
import { statsRouter } from '../src/routes/stats.js';
import Application from '../src/models/Application.js';
import Property from '../src/models/Property.js';

// Exercise the route and its permission check without an HTTP server or database.
function readStats(role) {
  const router = statsRouter({
    async authenticate(req) {
      if (!role) throw Object.assign(new Error(), { status: 401 });
      req.user = { role };
    }
  });
  return new Promise((resolve, reject) => {
    router.handle({ method: 'GET', url: '/' }, { json: resolve }, reject);
  });
}

test('only administrators can query the statistics collections', async t => {
  const properties = t.mock.method(Property, 'aggregate', async () => []);
  const applications = t.mock.method(Application, 'aggregate', async () => []);
  await assert.rejects(readStats(), { status: 401 });
  for (const role of ['staff', 'citizen']) {
    await assert.rejects(readStats(role), { status: 403, code: 'FORBIDDEN' });
  }
  assert.equal(properties.mock.callCount(), 0);
  assert.equal(applications.mock.callCount(), 0);
});

test('archived properties count toward the total but only available properties can receive applications', async t => {
  t.mock.method(Property, 'aggregate', async () => [
    { _id: { status: 'available', type: 'rent' }, count: 2 },
    { _id: { status: 'available', type: 'sale' }, count: 3 },
    { _id: { status: 'archived', type: 'sale' }, count: 1 },
    { _id: { status: 'rented', type: 'rent' }, count: 2, monthlyRentMinor: 21000 }
  ]);
  t.mock.method(Application, 'aggregate', async () => []);
  const stats = await readStats('admin');
  assert.deepEqual(stats.properties, {
    total: 8, available: 5,
    byStatus: { available: 5, in_procedure: 0, rented: 2, sold: 0, archived: 1 },
    byType: { rent: 4, sale: 4 }
  });
  assert.equal(stats.monthlyRentMinor, 21000);
  assert.equal(stats.applicationsByMonth.length, 6);
  assert.ok(stats.applicationsByMonth.every(row => row.count === 0));
});

test('the six Sofia months start a new year before UTC and preserve gaps in submissions', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T22:15:00Z') });
  t.mock.method(Property, 'aggregate', async () => []);
  t.mock.method(Application, 'aggregate', async () => [
    { _id: '2027-01', count: 1 }, { _id: '2026-08', count: 4 }
  ]);
  const stats = await readStats('admin');
  assert.equal(stats.properties.total, 0);
  assert.deepEqual(stats.applicationsByMonth, [
    { month: '2026-08', count: 4 }, { month: '2026-09', count: 0 },
    { month: '2026-10', count: 0 }, { month: '2026-11', count: 0 },
    { month: '2026-12', count: 0 }, { month: '2027-01', count: 1 }
  ]);
});
