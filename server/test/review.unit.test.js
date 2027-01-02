import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Application from '../src/models/Application.js';
import Auction from '../src/models/Auction.js';
import Property from '../src/models/Property.js';
import { applicationsRouter } from '../src/routes/applications.js';
import { auctionsRouter, createAuction, recordWinner } from '../src/routes/auctions.js';
import { decide, notifyApplicant } from '../src/services/review.js';
import { decisionInput, parse } from '../src/services/validation.js';

const id = () => new mongoose.Types.ObjectId();
const officer = String(id());
const selecting = value => ({ select: async () => value });
const application = (status, applicant = id()) => ({ _id: id(), applicant, property: id(), type: 'rent', status });
const response = () => ({ status() { return this; }, json(data) { this.data = data; } });
const request = (body, params = {}) => ({ body, params, user: { id: officer }, app: { locals: { sendMail: async () => {} } } });

function setup(t, current, { free = true, moved = true, approved = false } = {}) {
  t.mock.method(Application, 'findById', () => selecting(current));
  t.mock.method(Application, 'exists', async () => approved ? { _id: current._id } : null);
  return {
    property: t.mock.method(Property, 'updateOne', async () => ({ matchedCount: free ? 1 : 0 })),
    write: t.mock.method(Application, 'findOneAndUpdate', async () => moved ? current : null)
  };
}

test('only staff can reach review and auction routes', async () => {
  const sessions = { authenticate: async req => { req.user = { id: officer, role: 'citizen' }; } };
  for (const [router, method, url] of [
    [applicationsRouter(sessions, 'uploads'), 'GET', '/'],
    [applicationsRouter(sessions, 'uploads'), 'GET', '/' + id()],
    [applicationsRouter(sessions, 'uploads'), 'PATCH', '/' + id() + '/status'],
    [auctionsRouter(sessions), 'GET', '/'], [auctionsRouter(sessions), 'POST', '/'],
    [auctionsRouter(sessions), 'GET', '/' + id()], [auctionsRouter(sessions), 'PATCH', '/' + id() + '/winner']
  ]) {
    await assert.rejects(new Promise((resolve, reject) => router.handle({ method, url, headers: {} }, {}, reject)), { status: 403 });
  }
});
test('a rejection needs a reason and an auction cannot be set directly', () => {
  for (const body of [{ status: 'rejected' }, { status: 'rejected', note: '  ' }, { status: 'auction' }, { status: 'approved', officer }]) {
    assert.throws(() => parse(decisionInput, body), { status: 400 });
  }
  assert.deepEqual(parse(decisionInput, { status: 'approved' }), { status: 'approved', note: '' });
});
test('statuses cannot be skipped or reopened', async t => {
  for (const [from, to] of [['submitted', 'approved'], ['submitted', 'rejected'], ['under_review', 'under_review'],
    ['auction', 'approved'], ['approved', 'rejected'], ['rejected', 'approved']]) {
    const { property, write } = setup(t, application(from));
    await assert.rejects(decide(id(), { status: to, note: 'x' }, officer), { code: 'INVALID_TRANSITION' });
    assert.equal(property.mock.callCount() + write.mock.callCount(), 0);
    t.mock.restoreAll();
  }
});
test('a decision records the officer, note and expected previous status', async t => {
  const current = application('submitted');
  const { property, write } = setup(t, current);
  await decide(current._id, { status: 'under_review', note: 'Checked' }, officer);
  const [filter, update] = write.mock.calls[0].arguments;
  assert.equal(filter.status, 'submitted');
  const { date, ...entry } = update.$push.history;
  assert.deepEqual(entry, { status: 'under_review', officer, note: 'Checked' });
  assert.ok(date instanceof Date);
  assert.equal(property.mock.callCount(), 0);
});
test('approval needs the property and leaves the application alone when it is taken', async t => {
  const current = application('under_review');
  const { property, write } = setup(t, current, { free: false });
  await assert.rejects(decide(current._id, { status: 'approved', note: '' }, officer), { code: 'PROPERTY_UNAVAILABLE' });
  assert.equal(property.mock.calls[0].arguments[0].type, 'rent');
  assert.equal(write.mock.callCount(), 0);
});
test('a lost approval releases the property unless the same application was approved', async t => {
  for (const approved of [false, true]) {
    const current = application('under_review');
    const { property } = setup(t, current, { moved: false, approved });
    await assert.rejects(decide(current._id, { status: 'approved', note: '' }, officer), { code: 'APPLICATION_CONFLICT' });
    assert.equal(property.mock.callCount(), approved ? 1 : 2);
    if (!approved) assert.equal(property.mock.calls[1].arguments[0].reservedFor, current._id);
    t.mock.restoreAll();
  }
});
test('staff cannot decide on their own application', async t => {
  setup(t, application('under_review', officer));
  await assert.rejects(decide(id(), { status: 'approved', note: '' }, officer), { code: 'OWN_APPLICATION' });
});
test('a mail failure is reported', async () => {
  const item = { applicant: { email: 'a@municipal.test' }, property: { title: 'Shop' }, status: 'rejected',
    history: [{ note: 'Missing form' }], populate: async () => {} };
  let text;
  assert.equal(await notifyApplicant(async mail => { text = mail.text; }, item), true);
  assert.match(text, /Missing form/);
  assert.equal(await notifyApplicant(async () => { throw new Error('Offline'); }, item), false);
});

const terms = (applications, changes = {}) => ({
  property: String(id()), startingPriceMinor: 10000, deadline: new Date(Date.now() + 3600e3).toISOString(),
  applications: applications.map(a => String(a._id)), ...changes
});
test('an auction needs two distinct participants and a future deadline', async () => {
  const [a, b] = [application('under_review'), application('under_review')];
  for (const body of [terms([a]), terms([a, a]), terms([a, b], { deadline: '2020-01-01T00:00:00Z' }), terms([a, b], { startingPriceMinor: 0 })]) {
    await assert.rejects(createAuction(request(body), response()), { status: 400 });
  }
});
test('opening an auction is undone when a participant changes meanwhile', async t => {
  const items = [application('under_review'), application('under_review')];
  t.mock.method(Property, 'findById', () => selecting({ type: 'rent', currency: 'EUR' }));
  t.mock.method(Application, 'find', () => selecting(items));
  const property = t.mock.method(Property, 'updateOne', async () => ({ matchedCount: 1 }));
  t.mock.method(Auction, 'create', async () => {});
  let calls = 0;
  t.mock.method(Application, 'findOneAndUpdate', async () => calls++ ? null : items[0]);
  const undo = t.mock.method(Application, 'updateMany', async () => {});
  const remove = t.mock.method(Auction, 'deleteOne', async () => {});
  await assert.rejects(createAuction(request(terms(items)), response()), { code: 'INVALID_PARTICIPANTS' });
  assert.deepEqual(undo.mock.calls[0].arguments[0]._id.$in, [items[0]._id]);
  assert.equal(remove.mock.callCount(), 1);
  assert.equal(property.mock.calls.at(-1).arguments[1].$set.status, 'available');
});
test('a winner must be a participant, after the deadline, and only once', async t => {
  const items = [application('auction'), application('auction')];
  const auction = { deadline: new Date(Date.now() + 3600e3), applications: items.map(({ _id, applicant }) => ({ _id, applicant })) };
  t.mock.method(Auction, 'findById', () => ({ populate: async () => auction }));
  const choose = t.mock.method(Auction, 'findOneAndUpdate', async () => null);
  const record = applicationId => recordWinner(request({ applicationId: String(applicationId) }, { id: String(id()) }), response());
  await assert.rejects(record(items[0]._id), { code: 'AUCTION_OPEN' });
  auction.deadline = new Date(Date.now() - 1000);
  await assert.rejects(record(id()), { code: 'NOT_A_PARTICIPANT' });
  assert.equal(choose.mock.callCount(), 0);
  await assert.rejects(record(items[0]._id), { code: 'AUCTION_CLOSED' });
});
