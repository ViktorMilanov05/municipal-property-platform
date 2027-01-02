import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { HttpError } from './catalogValidation.js';

const formats = {
  'image/jpeg': { ext: '.jpg', match: b => b.length >= 4 && b[0] === 255 && b[1] === 216 && b[2] === 255 },
  'image/png': { ext: '.png', match: b => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) },
  'image/webp': { ext: '.webp', match: b => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
  'application/pdf': { ext: '.pdf', match: b => b.length >= 5 && b.toString('ascii', 0, 5) === '%PDF-' }
};
export const receiveFile = multer({
  storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 0, parts: 1 }
}).single('file');

export function sendStoredFile(storage, file, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  if (file.mimeType === 'application/pdf') res.attachment(file.name);
  else res.set('Content-Disposition', 'inline');
  res.type(file.mimeType);
  res.sendFile(storage.resolve(file.storageKey), error => {
    if (error) next(error.code === 'ENOENT' || error.status === 404 ? new HttpError(404, 'File not found.', 'NOT_FOUND') : error);
  });
}

export function checkUpload(file, kind) {
  if (!file?.buffer?.length) throw new HttpError(400, 'Choose a file.', 'FILE_REQUIRED');
  const allowed = kind === 'photos' ? ['image/jpeg', 'image/png', 'image/webp'] : ['application/pdf'];
  const mimeType = allowed.find(type => formats[type].match(file.buffer));
  if (!mimeType || file.mimetype !== mimeType) throw new HttpError(415, kind === 'photos' ? 'Only JPEG, PNG and WebP files are allowed.' : 'Only PDF documents are allowed.', 'UNSUPPORTED_FILE');
  let originalName = file.originalname || 'file';
  // Busboy uses Latin-1 for filename parameters; recover valid UTF-8 filenames where possible.
  if (/[^\x00-\x7f]/.test(originalName) && [...originalName].every(c => c.charCodeAt(0) <= 255)) {
    const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
    if (!decoded.includes('\ufffd')) originalName = decoded;
  }
  const name = path.basename(originalName.replace(/\\/g, '/')).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 160) || 'file';
  return { name, mimeType, size: file.buffer.length, ext: formats[mimeType].ext };
}
export function createFileStorage(directory) {
  const root = path.resolve(directory);
  return {
    async save(file, kind) {
      const { ext, ...metadata } = checkUpload(file, kind);
      await fs.mkdir(root, { recursive: true });
      const storageKey = randomUUID() + ext;
      await fs.writeFile(path.join(root, storageKey), file.buffer, { flag: 'wx' });
      return { ...metadata, storageKey };
    },
    resolve(key) {
      if (!/^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/.test(key)) throw new HttpError(404, 'File not found.', 'NOT_FOUND');
      return path.join(root, key);
    },
    async remove(key) {
      await fs.rm(this.resolve(key), { force: true });
    }
  };
}
