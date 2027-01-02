import { Router } from 'express';
import { allow } from '../middleware/security.js';
import Application from '../models/Application.js';
import Property from '../models/Property.js';
import { HttpError, requireId } from '../services/catalogValidation.js';
import { contractInput, parse, paymentInput } from '../services/validation.js';
import { addReceipt, buildSchedule, paidMinor } from '../services/contracts.js';

const missing = () => new HttpError(404, 'Contract not found.', 'NOT_FOUND');
const conflict = () => new HttpError(409, 'This application or property is no longer eligible for a contract.', 'CONTRACT_CONFLICT');

function contractDto(property, contract, details = true) {
  const { _id, application, citizenName, type, currency, startDate, endDate, amountMinor, createdAt, payments } = contract;
  const remaining = payments.filter(payment => paidMinor(payment) < payment.amountMinor);
  const outstandingMinor = remaining.reduce((sum, payment) => sum + payment.amountMinor - paidMinor(payment), 0);
  const result = {
    _id, application, citizenName, type, currency, startDate, endDate, amountMinor, createdAt,
    property: { _id: property._id, title: property.title, address: property.address },
    outstandingMinor, nextDueDate: remaining[0]?.dueDate ?? null
  };
  if (details) {
    result.payments = payments.map(payment => ({
      _id: payment._id, dueDate: payment.dueDate, amountMinor: payment.amountMinor, paidMinor: paidMinor(payment),
      receipts: payment.receipts.map(({ amountMinor, paidOn }) => ({ amountMinor, paidOn }))
    }));
  }
  return result;
}

async function eligibleApplications(req, res) {
  const applications = await Application.find({ status: 'approved' })
    .select('applicant property type').sort({ updatedAt: -1 })
    .populate({ path: 'applicant', select: 'name', match: { verified: true } })
    .populate({ path: 'property', select: 'title address price type', match: { status: 'in_procedure', currency: 'EUR' } });
  res.json(applications.filter(a => a.applicant && a.property?.type === a.type)
    .map(a => ({ _id: a._id, citizenName: a.applicant.name, property: a.property, type: a.type })));
}

export async function createContract(req, res) {
  const input = parse(contractInput, req.body);
  const application = await Application.findOne({ _id: input.applicationId, status: 'approved' })
    .populate({ path: 'applicant', select: 'name email', match: { verified: true } });
  if (!application?.applicant || application.type !== input.type) throw conflict();

  // Load the version key. Property.save() checks it on every write (optimisticConcurrency).
  const property = await Property.findOne({
    _id: application.property, status: 'in_procedure', type: application.type, currency: 'EUR'
  }).select('+contracts');
  if (!property || property.contracts.some(c => c.application.equals(application._id) ||
      c.type === 'sale' || c.endDate >= input.startDate)) throw conflict();

  const contract = property.contracts.create({
    application: application._id, citizen: application.applicant._id, citizenName: application.applicant.name,
    createdBy: req.user.id, type: application.type, currency: property.currency,
    startDate: input.startDate, endDate: input.endDate, amountMinor: input.amountMinor,
    payments: buildSchedule(input)
  });
  property.contracts.push(contract);
  property.$where = { status: 'in_procedure', type: application.type, 'contracts.application': { $ne: application._id } };
  property.status = contract.type === 'rent' ? 'rented' : 'sold';
  try {
    await property.save();
  } catch (error) {
    if (error.code === 11000 || error.name === 'VersionError') throw conflict();
    throw error;
  }

  let notificationSent = true;
  try {
    await req.app.locals.sendMail({
      to: application.applicant.email,
      subject: 'Your municipal property contract',
      text: 'Your contract for ' + property.title + ' is ready. Sign in and open My contracts to see the payment schedule.'
    });
  } catch {
    notificationSent = false;
  }
  res.status(201).json({ ...contractDto(property, contract), notificationSent });
}

async function listContracts(req, res) {
  const citizen = req.user.role === 'citizen' ? req.user.id : null;
  const filter = citizen ? { 'contracts.citizen': citizen } : { 'contracts.0': { $exists: true } };
  const properties = await Property.find(filter).select('title address contracts');
  const items = properties.flatMap(property => property.contracts
    .filter(contract => !citizen || contract.citizen.equals(citizen))
    .map(contract => contractDto(property, contract, false)));
  res.json(items.sort((a, b) => b.createdAt - a.createdAt));
}

async function getContract(req, res) {
  const id = requireId(req.params.id, 'contract ID');
  const scope = { _id: id };
  if (req.user.role === 'citizen') scope.citizen = req.user.id;
  const property = await Property.findOne({ contracts: { $elemMatch: scope } }).select('title address contracts');
  if (!property) throw missing();
  res.json(contractDto(property, property.contracts.id(id)));
}

async function recordPayment(req, res) {
  const id = requireId(req.params.id, 'contract ID');
  const paymentId = requireId(req.params.paymentId, 'installment ID');
  const input = parse(paymentInput, req.body);
  const property = await Property.findOne({ 'contracts._id': id }).select('+contracts');
  const contract = property?.contracts.id(id);
  const payment = contract?.payments.id(paymentId);
  if (!payment) throw missing();
  addReceipt(payment, input, req.user.id);
  await property.save();
  res.json(contractDto(property, contract));
}

export function contractsRouter(sessions) {
  const router = Router();
  const staff = allow(sessions.authenticate, 'staff', 'admin');
  router.get('/eligible', staff, eligibleApplications);
  router.post('/preview', staff, (req, res) => {
    res.json(buildSchedule(parse(contractInput, req.body)));
  });
  router.post('/', staff, createContract);
  router.get('/', staff, listContracts);
  router.get('/mine', allow(sessions.authenticate, 'citizen'), listContracts);
  router.get('/:id', allow(sessions.authenticate, 'citizen', 'staff', 'admin'), getContract);
  router.patch('/:id/payments/:paymentId', staff, recordPayment);
  return router;
}
