import { Router } from 'express';
import mongoose from 'mongoose';
import Application from '../models/Application.js';
import Auction from '../models/Auction.js';
import Property from '../models/Property.js';
import { allow, limit } from '../middleware/security.js';
import { HttpError, requireId } from '../services/catalogValidation.js';
import { createFileStorage, receiveFile, sendStoredFile } from '../services/fileStorage.js';
import { decide, notifyApplicant } from '../services/review.js';
import { applicationInput, applicationPage, decisionInput, parse } from '../services/validation.js';

const MAX_DOCUMENTS = 5;
const notFound = () => new HttpError(404, 'Application not found.', 'NOT_FOUND');
const withProperty = query => query.populate('property', 'title address district area type price currency status');

// Excludes the officer: citizens see the decision and its reason, not who made it.
export function applicationDto(a) {
  const id = String(a._id);
  const p = a.property;
  return {
    _id: id, type: a.type, message: a.message, status: a.status,
    property: p && {
      _id: String(p._id), title: p.title, address: p.address, district: p.district, area: p.area,
      type: p.type, price: p.price, currency: p.currency, status: p.status
    },
    documents: a.documents.map(f => ({
      _id: String(f._id), name: f.name, mimeType: f.mimeType, size: f.size, uploadedAt: f.uploadedAt,
      url: `/api/applications/${id}/documents/${f._id}`
    })),
    history: a.history.map(({ status, date, note }) => ({ status, date, note })),
    createdAt: a.createdAt, updatedAt: a.updatedAt
  };
}

export async function submitApplication(req, res) {
  const data = parse(applicationInput, req.body);
  const property = await Property.findOne({ _id: data.property, status: { $ne: 'archived' } }).select('status type');
  if (!property) throw new HttpError(404, 'Property not found.', 'NOT_FOUND');
  if (property.status !== 'available') throw new HttpError(409, 'This property is not open for applications.', 'PROPERTY_UNAVAILABLE');
  if (property.type !== data.type) throw new HttpError(400, 'The application type does not match the offer.', 'TYPE_MISMATCH');
  let application;
  try {
    application = await Application.create({
      ...data, applicant: req.user.id, status: 'submitted', history: [{ status: 'submitted' }]
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    throw new HttpError(409, 'You already have an active application for this property.', 'ALREADY_APPLIED');
  }
  res.status(201).json(applicationDto(await withProperty(application)));
}

export async function listOwnApplications(req, res) {
  const items = await withProperty(Application.find({ applicant: req.user.id }).sort({ createdAt: -1, _id: -1 }));
  res.json(items.map(applicationDto));
}

export function attachDocument(storage) {
  return async (req, res) => {
    const open = { _id: requireId(req.params.id), applicant: req.user.id };
    const current = await Application.findOne(open).select('status');
    if (!current) throw notFound();
    if (current.status !== 'submitted') throw new HttpError(409, 'Documents can be added only before the review starts.', 'NOT_EDITABLE');
    const file = await storage.save(req.file, 'documents');
    try {
      const updated = await withProperty(Application.findOneAndUpdate(
        { ...open, status: 'submitted', [`documents.${MAX_DOCUMENTS - 1}`]: { $exists: false } },
        { $push: { documents: { ...file, _id: new mongoose.Types.ObjectId(), uploadedAt: new Date() } }, $inc: { __v: 1 } },
        { returnDocument: 'after', runValidators: true }
      ));
      if (!updated) throw new HttpError(409, `The application has changed or already has ${MAX_DOCUMENTS} documents.`, 'UPLOAD_CONFLICT');
      res.status(201).json(applicationDto(updated));
    } catch (error) {
      await storage.remove(file.storageKey).catch(() => console.error(JSON.stringify({ event: 'orphaned_upload', requestId: req.id })));
      throw error;
    }
  };
}

export function readDocument(storage) {
  return async (req, res, next) => {
    const documentId = requireId(req.params.documentId, 'document ID');
    const own = req.user.role === 'citizen' ? { applicant: req.user.id } : {};
    const application = await Application.findOne({ _id: requireId(req.params.id), ...own }).select('documents');
    // The same answer for a missing and another person's application.
    const file = application?.documents.id(documentId);
    if (!file) throw notFound();
    sendStoredFile(storage, file, res, next);
  };
}

const forStaff = query => withProperty(query).populate([
  { path: 'applicant', select: 'name email' }, { path: 'history.officer', select: 'name' }
]);

export function staffApplicationDto(a) {
  return {
    ...applicationDto(a),
    applicant: a.applicant && { _id: String(a.applicant._id), name: a.applicant.name, email: a.applicant.email },
    history: a.history.map(({ status, date, note, officer }) => ({ status, date, note, officer: officer?.name ?? null }))
  };
}

export async function listApplications(req, res) {
  const { page, limit: size, ...filter } = parse(applicationPage, req.query);
  const [items, total] = await Promise.all([
    forStaff(Application.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * size).limit(size)),
    Application.countDocuments(filter)
  ]);
  res.json({ items: items.map(staffApplicationDto), page, limit: size, total, totalPages: Math.ceil(total / size) });
}

async function staffDetails(id) {
  const [application, auction] = await Promise.all([
    forStaff(Application.findById(id)), Auction.findOne({ applications: id }).select('_id')
  ]);
  if (!application) throw notFound();
  return { ...staffApplicationDto(application), auction: auction ? String(auction._id) : null };
}

export async function getApplication(req, res) {
  res.json(await staffDetails(requireId(req.params.id)));
}

export async function changeStatus(req, res) {
  const id = requireId(req.params.id);
  const updated = await decide(id, parse(decisionInput, req.body), req.user.id);
  const notificationSent = await notifyApplicant(req.app.locals.sendMail, updated);
  res.json({ ...await staffDetails(id), notificationSent });
}

// Keep /mine above any /:id route.
export function applicationsRouter(sessions, uploadDir) {
  const router = Router();
  const storage = createFileStorage(uploadDir);
  const citizen = allow(sessions.authenticate, 'citizen');
  const staff = allow(sessions.authenticate, 'staff', 'admin');
  const perUser = { keyGenerator: req => req.user.id };
  router.post('/', citizen, limit(20, 15, perUser), submitApplication);
  router.get('/mine', citizen, listOwnApplications);
  router.get('/', staff, listApplications);
  router.get('/:id', staff, getApplication);
  router.patch('/:id/status', staff, changeStatus);
  router.post('/:id/documents', citizen, limit(30, 15, perUser), receiveFile, attachDocument(storage));
  router.get('/:id/documents/:documentId', allow(sessions.authenticate), readDocument(storage));
  return router;
}
