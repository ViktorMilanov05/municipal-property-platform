import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Application, { ACTIVE_STATUSES } from '../src/models/Application.js';
import Favourite from '../src/models/Favourite.js';
import Property from '../src/models/Property.js';
import { attachDocument, readDocument, submitApplication } from '../src/routes/applications.js';
import { addFavourite } from '../src/routes/watchlist.js';

const id = () => new mongoose.Types.ObjectId().toString();
const user = { id: id(), role: 'citizen' };
const selecting = value => ({ select: async () => value });
const response = () => ({ status(code) { this.code = code; return this; }, json(data) { this.data = data; }, sendStatus(code) { this.code = code; } });
const body = (changes = {}) => ({ property: id(), type: 'rent', message: 'A small bakery.', ...changes });

test('an application takes its owner and status from the server', async t => {
  t.mock.method(Property, 'findOne', () => selecting({ status: 'available', type: 'rent' }));
  const create = t.mock.method(Application, 'create', async data => Object.assign(new Application(data), { populate: async function () { return this; } }));
  const res = response();
  await submitApplication({ user, body: body() }, res);
  const saved = create.mock.calls[0].arguments[0];
  assert.equal(saved.applicant, user.id);
  assert.deepEqual(saved.history, [{ status: 'submitted' }]);
  assert.equal(res.code, 201);
  for (const change of [{ status: 'approved' }, { applicant: id() }, { message: '   ' }, { property: { $ne: null } }]) {
    await assert.rejects(submitApplication({ user, body: body(change) }, response()), { status: 400 });
  }
  assert.equal(create.mock.callCount(), 1);
});
test('an application needs an available property with the same offer type', async t => {
  const create = t.mock.method(Application, 'create', async () => assert.fail('must not be saved'));
  for (const [property, code] of [[null, 'NOT_FOUND'], [{ status: 'in_procedure', type: 'rent' }, 'PROPERTY_UNAVAILABLE'],
    [{ status: 'available', type: 'sale' }, 'TYPE_MISMATCH']]) {
    const mock = t.mock.method(Property, 'findOne', () => selecting(property));
    await assert.rejects(submitApplication({ user, body: body() }, response()), { code });
    mock.mock.restore();
  }
  assert.equal(create.mock.callCount(), 0);
});
test('a second active application is refused by the unique index', async t => {
  const [, options] = Application.schema.indexes().find(([, o]) => o.unique);
  assert.deepEqual(options.partialFilterExpression, { status: { $in: ACTIVE_STATUSES } });
  t.mock.method(Property, 'findOne', () => selecting({ status: 'available', type: 'rent' }));
  t.mock.method(Application, 'create', async () => { throw Object.assign(new Error(), { code: 11000 }); });
  await assert.rejects(submitApplication({ user, body: body() }, response()), { status: 409, code: 'ALREADY_APPLIED' });
});
test('a document is readable by its applicant and staff only', async t => {
  const find = t.mock.method(Application, 'findOne', () => selecting(null));
  const params = { id: id(), documentId: id() };
  for (const role of ['citizen', 'staff', 'admin']) {
    await assert.rejects(readDocument({})({ user: { ...user, role }, params }, {}), { status: 404 });
  }
  assert.deepEqual(find.mock.calls.map(c => c.arguments[0]), [{ _id: params.id, applicant: user.id }, { _id: params.id }, { _id: params.id }]);
});
test('a rejected upload leaves no file behind', async t => {
  t.mock.method(Application, 'findOne', () => selecting({ status: 'submitted' }));
  t.mock.method(Application, 'findOneAndUpdate', () => ({ populate: async () => null }));
  const removed = [];
  const storage = { save: async () => ({ storageKey: 'key' }), remove: async key => { removed.push(key); } };
  await assert.rejects(attachDocument(storage)({ user, params: { id: id() } }, response()), { code: 'UPLOAD_CONFLICT' });
  assert.deepEqual(removed, ['key']);
});
test('saving is scoped to the signed-in user and hides archived properties', async t => {
  const exists = t.mock.method(Property, 'exists', async () => null);
  const write = t.mock.method(Favourite, 'updateOne', async () => ({}));
  const req = { user, params: { propertyId: id() } };
  await assert.rejects(addFavourite(req, response()), { status: 404 });
  assert.deepEqual(exists.mock.calls[0].arguments[0].status, { $ne: 'archived' });
  exists.mock.mockImplementation(async () => ({}));
  await addFavourite(req, response());
  assert.deepEqual(write.mock.calls[0].arguments[0], { user: user.id, property: req.params.propertyId });
});
