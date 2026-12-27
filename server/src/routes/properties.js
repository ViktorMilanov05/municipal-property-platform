import { Router } from 'express';
import multer from 'multer';
import { createFileStorage } from '../services/fileStorage.js';
import Property from '../models/Property.js';
import Category from '../models/Category.js';
import { HttpError, requireId, validateProperty, buildPropertyQuery } from '../services/catalogValidation.js';

const notFound = () => new HttpError(404, 'Property not found.', 'NOT_FOUND');
const conflict = () => new HttpError(409, 'The property cannot be edited in its current status or has changed.', 'PROPERTY_NOT_EDITABLE');
const publicQuery = req => ({
  _id: requireId(req.params.id),
  ...(req.catalogStaff ? {} : { status: { $ne: 'archived' } })
});
const populated = query => query.populate('category', 'name description');
function fileDto(file, propertyId) {
  return {
    _id: String(file._id), name: file.name, mimeType: file.mimeType, size: file.size, uploadedAt: file.uploadedAt,
    url: `/api/properties/${propertyId}/files/${file._id}`
  };
}
function propertyDto(p) {
  const id = String(p._id);
  return {
    _id: id, title: p.title, address: p.address, district: p.district,
    coordinates: { lat: p.coordinates.lat, lng: p.coordinates.lng }, area: p.area,
    category: p.category ? { _id: String(p.category._id), name: p.category.name, description: p.category.description ?? '' } : null,
    price: p.price, currency: p.currency, type: p.type, status: p.status,
    actNumber: p.actNumber, description: p.description,
    photos: p.photos.map(f => fileDto(f, id)), documents: p.documents.map(f => fileDto(f, id)),
    createdAt: p.createdAt, updatedAt: p.updatedAt
  };
}
async function ensureCategory(id) {
  if (!(await Category.exists({ _id: id }))) throw new HttpError(400, 'Category does not exist.', 'CATEGORY_NOT_FOUND');
}
async function listProperties(req, res) {
  const { filter, page, limit, skip } = buildPropertyQuery(req.query, req.catalogStaff);
  const [items, total] = await Promise.all([
    populated(Property.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit)),
    Property.countDocuments(filter)
  ]);
  res.json({ items: items.map(propertyDto), page, limit, total, totalPages: Math.ceil(total / limit) });
}
async function getProperty(req, res) {
  const property = await populated(Property.findOne(publicQuery(req)));
  if (!property) throw notFound();
  res.json(propertyDto(property));
}
async function createProperty(req, res) {
  const data = validateProperty(req.body);
  await ensureCategory(data.category);
  const property = await Property.create(data);
  await property.populate('category', 'name description');
  res.status(201).json(propertyDto(property));
}
async function requireEditable(id) {
  const property = await Property.findById(id).select('status');
  if (!property) throw notFound();
  if (property.status !== 'available') throw conflict();
}
async function updateProperty(req, res) {
  const id = requireId(req.params.id);
  const data = validateProperty(req.body, true);
  await requireEditable(id);
  if (data.category) await ensureCategory(data.category);
  const property = await populated(Property.findOneAndUpdate(
    { _id: id, status: 'available' }, { $set: data, $inc: { __v: 1 } }, { new: true, runValidators: true }
  ));
  if (!property) throw conflict();
  res.json(propertyDto(property));
}
async function archiveProperty(req, res) {
  const id = requireId(req.params.id);
  const current = await Property.findById(id).select('status');
  if (!current) throw notFound();
  if (current.status === 'archived') return res.sendStatus(204);
  if (!['available', 'sold'].includes(current.status)) throw new HttpError(409, 'The property has an active lease or procedure.', 'PROPERTY_IN_USE');
  const property = await Property.findOneAndUpdate({ _id: id, status: current.status }, { $set: { status: 'archived' }, $inc: { __v: 1 } });
  if (!property) throw conflict();
  res.sendStatus(204);
}
function uploadPropertyFile(storage, kind) {
  return async (req, res) => {
    const id = requireId(req.params.id);
    await requireEditable(id);
    const file = await storage.save(req.file, kind);
    let property;
    try {
      property = await populated(Property.findOneAndUpdate({
        _id: id, status: 'available', [`${kind}.19`]: { $exists: false }
      }, { $push: { [kind]: { ...file, _id: new Property.base.Types.ObjectId(), uploadedAt: new Date() } }, $inc: { __v: 1 } }, { new: true, runValidators: true }));
      if (!property) throw new HttpError(409, 'The property has changed or the limit of 20 files has been reached.', 'UPLOAD_CONFLICT');
    } catch (error) {
      await storage.remove(file.storageKey).catch(console.error);
      throw error;
    }
    res.status(201).json(propertyDto(property));
  };
}
function getPropertyFile(storage) {
  return async (req, res, next) => {
    const fileId = requireId(req.params.fileId, 'file ID');
    const property = await Property.findOne(publicQuery(req)).select('photos documents');
    if (!property) throw notFound();
    const file = property.photos.id(fileId) ?? property.documents.id(fileId);
    if (!file) throw new HttpError(404, 'File not found.', 'NOT_FOUND');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'private, no-store');
    if (file.mimeType === 'application/pdf') res.attachment(file.name);
    else res.set('Content-Disposition', 'inline');
    res.type(file.mimeType);
    res.sendFile(storage.resolve(file.storageKey), error => {
      if (error) next(error.code === 'ENOENT' || error.status === 404 ? new HttpError(404, 'File not found.', 'NOT_FOUND') : error);
    });
  };
}

// The local development server passes a simple middleware; the shared app must use JWT staff authorization.
export function createPropertyRouter(requireStaff = (req, res, next) => next(new HttpError(401, 'Authentication is required.')), uploadDir = 'uploads') {
  const router = Router();
  const storage = createFileStorage(uploadDir);
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 0, parts: 1 } }).single('file');

  function scope(req, res, next) {
    if (req.query.scope === undefined || req.query.scope === 'public') return next();
    if (req.query.scope !== 'staff') return next(new HttpError(400, 'Invalid scope.'));
    requireStaff(req, res, error => {
      if (error) return next(error);
      req.catalogStaff = true;
      next();
    });
  }

  router.get('/', scope, listProperties);
  router.post('/', requireStaff, createProperty);
  router.get('/:id/files/:fileId', scope, getPropertyFile(storage));
  router.post('/:id/photos', requireStaff, upload, uploadPropertyFile(storage, 'photos'));
  router.post('/:id/documents', requireStaff, upload, uploadPropertyFile(storage, 'documents'));
  router.get('/:id', scope, getProperty);
  router.patch('/:id', requireStaff, updateProperty);
  router.delete('/:id', requireStaff, archiveProperty);
  return router;
}
