import { Router } from 'express';
import Favourite from '../models/Favourite.js';
import Property from '../models/Property.js';
import { allow } from '../middleware/security.js';
import { HttpError, requireId } from '../services/catalogValidation.js';
import { propertyDto } from './properties.js';

export async function listFavourites(req, res) {
  const saved = await Favourite.find({ user: req.user.id }).sort({ createdAt: -1, _id: -1 })
    .populate({ path: 'property', match: { status: { $ne: 'archived' } }, populate: { path: 'category', select: 'name description' } });
  res.json(saved.filter(item => item.property).map(item => propertyDto(item.property)));
}
export async function addFavourite(req, res) {
  const property = requireId(req.params.propertyId);
  if (!await Property.exists({ _id: property, status: { $ne: 'archived' } })) {
    throw new HttpError(404, 'Property not found.', 'NOT_FOUND');
  }
  const pair = { user: req.user.id, property };
  try {
    await Favourite.updateOne(pair, { $setOnInsert: pair }, { upsert: true });
  } catch (error) { if (error.code !== 11000) throw error; }
  res.sendStatus(204);
}
export async function removeFavourite(req, res) {
  await Favourite.deleteOne({ user: req.user.id, property: requireId(req.params.propertyId) });
  res.sendStatus(204);
}

export function watchlistRouter(sessions) {
  const router = Router();
  router.use(allow(sessions.authenticate, 'citizen'));
  router.get('/', listFavourites);
  router.post('/:propertyId', addFavourite);
  router.delete('/:propertyId', removeFavourite);
  return router;
}
