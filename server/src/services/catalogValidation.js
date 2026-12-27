import mongoose from 'mongoose';
import { PROPERTY_TYPES, PROPERTY_STATUSES, CURRENCIES } from '../models/Property.js';

export class HttpError extends Error {
  constructor(status, message, code = 'REQUEST_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function invalid(message) {
  throw new HttpError(400, message, 'VALIDATION_ERROR');
}

export function requireId(id, label = 'ID') {
  if (!mongoose.isObjectIdOrHexString(id)) invalid('Invalid ' + label + '.');
  return id;
}

function checkBody(body, allowed, partial) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('A JSON object is required.');
  if (partial && !Object.keys(body).length) invalid('No fields to update.');
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) invalid('Field not allowed: ' + key);
  }
}

function checkText(value, label, max, optional = false) {
  if (typeof value !== 'string' || value.trim().length > max || (!optional && !value.trim())) {
    invalid('Invalid field: ' + label);
  }
  return value.trim();
}

function checkNumber(value, label, min, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    invalid('Invalid number: ' + label);
  }
}

export function validateCategory(body, partial = false) {
  checkBody(body, ['name','description'], partial);
  const data = { ...body };
  if (!partial || 'name' in body) data.name = checkText(body.name, 'Name', 100);
  if ('description' in body) data.description = checkText(body.description, 'Description', 500, true);
  return data;
}

export function validateProperty(body, partial = false) {
  const required = ['title', 'address', 'district', 'coordinates', 'area', 'category', 'price', 'type', 'actNumber'];
  checkBody(body, [...required, 'currency', 'description'], partial);
  if (!partial) {
    for (const field of required) if (!(field in body)) invalid('Missing field: ' + field);
  }
  const data = { ...body };
  for (const [field, max] of Object.entries({ title: 150, address: 250, district: 100, actNumber: 100, description: 3000 })) {
    if (field in data) data[field] = checkText(data[field], field, max, field === 'description');
  }
  if ('coordinates' in data) {
    checkBody(data.coordinates, ['lat', 'lng'], false);
    checkNumber(data.coordinates.lat, 'Location', -90, 90);
    checkNumber(data.coordinates.lng, 'Location', -180, 180);
  }
  if ('area' in data) checkNumber(data.area, 'Area', 0.01);
  if ('price' in data) checkNumber(data.price, 'Price', 0);
  if ('category' in data) requireId(data.category, 'category ID');
  if ('type' in data && !PROPERTY_TYPES.includes(data.type)) invalid('Invalid property type.');
  if ('currency' in data && !CURRENCIES.includes(data.currency)) invalid('Invalid currency.');
  return data;
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function queryNumber(value, name, min, max, fallback) {
  if (value === undefined || value === '') return fallback;
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) invalid('Invalid parameter: ' + name);
  const number = Number(value);
  checkNumber(number, name, min, max);
  return number;
}

export function buildPropertyQuery(query, staff = false) {
  const filter = staff ? {} : { status: { $ne: 'archived' } };
  if (query.type) {
    if (!PROPERTY_TYPES.includes(query.type)) invalid('Invalid offer type.');
    filter.type = query.type;
  }
  if (query.category) filter.category = requireId(query.category, 'category ID');
  if (query.district) {
    const district = checkText(query.district, 'District', 100);
    filter.district = { $regex: '^' + escapeRegex(district) + '$', $options: 'i' };
  }
  if (query.status) {
    if (!PROPERTY_STATUSES.includes(query.status)) invalid('Invalid status.');
    if (!staff && query.status === 'archived') throw new HttpError(403, 'Archived properties are available to staff only.');
    filter.status = query.status;
  }

  const minArea = queryNumber(query.minArea, 'minArea', 0, Number.MAX_SAFE_INTEGER);
  const maxArea = queryNumber(query.maxArea, 'maxArea', 0, Number.MAX_SAFE_INTEGER);
  if (minArea !== undefined && maxArea !== undefined && minArea > maxArea) invalid('Invalid area range.');
  if (minArea !== undefined || maxArea !== undefined) {
    filter.area = {};
    if (minArea !== undefined) filter.area.$gte = minArea;
    if (maxArea !== undefined) filter.area.$lte = maxArea;
  }
  if (query.q) {
    const q = escapeRegex(checkText(query.q, 'Search', 100));
    filter.$or = ['title','address','district','actNumber','description'].map(field => ({ [field]: { $regex: q, $options: 'i' } }));
  }

  const page = queryNumber(query.page, 'page', 1, 100000, 1);
  const limit = queryNumber(query.limit, 'limit', 1, 100, 12);
  if (!Number.isInteger(page) || !Number.isInteger(limit)) invalid('page and limit must be integers.');
  return { filter, page, limit, skip: (page - 1) * limit };
}
