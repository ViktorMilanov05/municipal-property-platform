import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Application from '../src/models/Application.js';
import Category from '../src/models/Category.js';
import Property from '../src/models/Property.js';
import User from '../src/models/User.js';
import { seedContractExamples } from '../src/seed/contractExamples.js';
import { contractsRouter } from '../src/routes/contracts.js';
import { propertyDto } from '../src/routes/properties.js';
import { buildSchedule } from '../src/services/contracts.js';

const id = () => new mongoose.Types.ObjectId();
const applicant = { _id: id(), name: 'Demo citizen', email: 'citizen@municipal.test' };
const citizen = { role: 'citizen', id: String(applicant._id) };
const staff = { role: 'staff', id: String(id()) };
const applicationId = String(id());
const rent = {
  applicationId, type: 'rent', startDate: '2024-01-15', endDate: '2024-03-31',
  firstDueDate: '2024-01-31', amountMinor: 10000
};
const sale = { applicationId, type: 'sale', startDate: '2024-01-15', amountMinor: 1500000 };

test('demo seed creates two eligible examples and leaves signed agreements alone on a rerun', async t => {
  t.mock.method(User.collection, 'findOne', async () => applicant);
  t.mock.method(Category.collection, 'findOne', async () => ({ _id: id(), name: 'Garage' }));
  const properties = new Map();
  t.mock.method(Property.collection, 'findOneAndUpdate', async (filter, update) => {
    const key = String(filter._id);
    assert.deepEqual(Object.keys(update), ['$setOnInsert']);
    if (!properties.has(key)) properties.set(key, { ...filter, ...update.$setOnInsert });
    return properties.get(key);
  });
  const application = t.mock.method(Application.collection, 'updateOne', async () => ({ upsertedCount: 1 }));
  await seedContractExamples();
  assert.equal(properties.size, 2);
  for (const { arguments: [filter, update] } of application.mock.calls) {
    const example = update.$setOnInsert;
    assert.equal(example.status, 'approved');
    const listing = properties.get(String(example.property));
    assert.equal(listing.type, example.type);
    assert.equal(listing.__v, 0);
    assert.equal(listing.status, 'in_procedure');
    assert.ok(filter._id);
    listing.status = listing.type === 'rent' ? 'rented' : 'sold';
  }
  await seedContractExamples();
  assert.equal(application.mock.callCount(), 2);
});

function call(user, method, url, body, sendMail = async () => {}) {
  const router = contractsRouter({ authenticate: async req => { req.user = user; } });
  return new Promise((resolve, reject) => {
    const req = { method, url, body, app: { locals: { sendMail } } };
    router.handle(req, { status() { return this; }, json: resolve }, reject);
  });
}

function example(type = 'rent') {
  return {
    _id: id(), __v: 3, title: 'Garage', address: 'Example 1', district: 'Lozenets',
    type, status: 'in_procedure', actNumber: 'Example', price: 100, currency: 'EUR',
    area: 20, category: id(), coordinates: { lat: 42, lng: 23 }
  };
}

function mockApproval(t, property) {
  t.mock.method(Application, 'findOne', filter => {
    assert.equal(filter.status, 'approved');
    assert.equal(filter._id, applicationId);
    return { populate: async () => ({ _id: new mongoose.Types.ObjectId(applicationId), applicant,
      property: property._id, type: property.type }) };
  });
  t.mock.method(Property.collection, 'findOne', async filter => {
    assert.equal(filter.status, 'in_procedure');
    assert.equal(filter.type, property.type);
    return property;
  });
}

test('dates clamp in February and return to the original day in March', () => {
  assert.deepEqual(buildSchedule(rent).map(p => p.dueDate), ['2024-01-31', '2024-02-29', '2024-03-31']);
  assert.deepEqual(buildSchedule(sale), [{ dueDate: sale.startDate, amountMinor: sale.amountMinor }]);
  for (const change of [{ endDate: rent.startDate }, { firstDueDate: '2024-01-10' }, { firstDueDate: '2024-02-15' }]) {
    assert.throws(() => buildSchedule({ ...rent, ...change }), { code: 'INVALID_PERIOD' });
  }
});

test('citizens cannot access staff data, sign contracts or enter payments', async () => {
  for (const [method, url] of [['GET', '/'], ['GET', '/eligible'], ['POST', '/preview'], ['POST', '/'],
    ['PATCH', '/' + id() + '/payments/' + id()]]) {
    await assert.rejects(call(citizen, method, url), { status: 403 });
  }
});

test('rejects invalid dates, fractional cents, forged ownership and unapproved applications', async t => {
  const lookup = t.mock.method(Application, 'findOne', () => ({ populate: async () => null }));
  for (const change of [{ amountMinor: 0 }, { amountMinor: 11.5 }, { citizen: citizen.id },
    { startDate: '2024-02-30' }, { endDate: null }]) {
    await assert.rejects(call(staff, 'POST', '/', { ...rent, ...change }), { status: 400 });
  }
  assert.equal(lookup.mock.callCount(), 0);
  await assert.rejects(call(staff, 'POST', '/', rent), { status: 409 });
});

for (const terms of [rent, sale]) {
  test(terms.type + ' saves the schedule and property status together even if mail fails', async t => {
    const property = example(terms.type);
    mockApproval(t, property);
    const update = t.mock.method(Property.collection, 'updateOne', async () => ({ matchedCount: 1 }));
    const result = await call(staff, 'POST', '/', terms, async () => { throw new Error('Offline'); });
    assert.equal(update.mock.callCount(), 1);
    const [filter, changes] = update.mock.calls[0].arguments;
    assert.equal(filter.__v, 3);
    assert.equal(changes.$set.status, terms.type === 'rent' ? 'rented' : 'sold');
    assert.ok(changes.$push?.contracts || changes.$set.contracts);
    assert.equal(result.payments.length, terms.type === 'rent' ? 3 : 1);
    assert.equal(result.citizenName, applicant.name);
    assert.equal(result.notificationSent, false);
    assert.equal(result.outstandingMinor, terms.type === 'rent' ? 30000 : sale.amountMinor);
  });
}

test('two competing signatures cannot both succeed or send duplicate mail', async t => {
  mockApproval(t, example());
  t.mock.method(Property.collection, 'updateOne', async () => ({ matchedCount: 0 }));
  const mail = t.mock.fn();
  await assert.rejects(call(staff, 'POST', '/', rent, mail), { code: 'CONTRACT_CONFLICT' });
  assert.equal(mail.mock.callCount(), 0);
});

function signedProperty() {
  const property = example();
  property.status = 'rented';
  property.contracts = [{
    _id: id(), application: id(), citizen: applicant._id, citizenName: applicant.name, createdBy: id(),
    type: 'rent', currency: 'EUR', startDate: rent.startDate, endDate: rent.endDate, amountMinor: rent.amountMinor,
    payments: buildSchedule(rent).map(p => ({ ...p, _id: id(), receipts: [] }))
  }];
  return property;
}

test('a citizen sees only their own contracts on a property with multiple tenants', async t => {
  const property = signedProperty();
  const other = { ...property.contracts[0], _id: id(), citizen: id(), citizenName: 'Another tenant' };
  property.contracts.push(other);
  t.mock.method(Property.collection, 'find', filter => {
    assert.equal(String(filter['contracts.citizen']), citizen.id);
    return { toArray: async () => [property] };
  });
  const result = await call(citizen, 'GET', '/mine');
  assert.deepEqual(result.map(c => c.citizenName), [applicant.name]);
  assert.equal('contracts' in propertyDto(Property.hydrate(property)), false);
  t.mock.method(Property.collection, 'findOne', async filter => {
    assert.equal(String(filter.contracts.$elemMatch.citizen), citizen.id);
    assert.equal(String(filter.contracts.$elemMatch._id), String(other._id));
    return null;
  });
  await assert.rejects(call(citizen, 'GET', '/' + other._id), { status: 404 });
});

test('partial payment, stale retry, overpayment and settlement of the balance', async t => {
  const property = signedProperty();
  const contract = property.contracts[0];
  const payment = contract.payments[0];
  const path = '/' + contract._id + '/payments/' + payment._id;
  t.mock.method(Property.collection, 'findOne', async () => property);
  const write = t.mock.method(Property.collection, 'updateOne', async () => ({ matchedCount: 1 }));
  const input = { amountMinor: 3500, paidOn: '2024-01-30', expectedPaidMinor: 0 };
  const partial = await call(staff, 'PATCH', path, input);
  assert.equal(partial.outstandingMinor, 26500);
  assert.equal(partial.payments[0].paidMinor, 3500);
  assert.equal('recordedBy' in partial.payments[0].receipts[0], false);
  payment.receipts = [{ ...input, recordedBy: staff.id }];
  await assert.rejects(call(staff, 'PATCH', path, input), { code: 'PAYMENT_CONFLICT' });
  const rest = { ...input, expectedPaidMinor: 3500, amountMinor: 6500 };
  await assert.rejects(call(staff, 'PATCH', path, { ...rest, amountMinor: 6501 }), { status: 400 });
  await assert.rejects(call(staff, 'PATCH', path, { ...rest, paidOn: '9998-12-01' }), { status: 400 });
  const settled = await call(staff, 'PATCH', path, rest);
  assert.equal(settled.nextDueDate, '2024-02-29');
  assert.equal(settled.outstandingMinor, 20000);
  assert.equal(write.mock.callCount(), 2);
});
