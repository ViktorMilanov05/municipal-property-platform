import { Router } from 'express';
import mongoose from 'mongoose';
import Application from '../models/Application.js';
import Auction from '../models/Auction.js';
import Property from '../models/Property.js';
import { allow } from '../middleware/security.js';
import { HttpError, requireId } from '../services/catalogValidation.js';
import { moveApplication, notifyApplicant, propertyTaken, refuseOwn, releaseProperty, reserveProperty } from '../services/review.js';
import { auctionInput, parse, winnerInput } from '../services/validation.js';

const missing = () => new HttpError(404, 'Auction not found.', 'NOT_FOUND');
const withDetails = query => query.populate([
  { path: 'property', select: 'title address type status' },
  { path: 'applications', select: 'applicant status createdAt', populate: { path: 'applicant', select: 'name email' } }
]);

export function auctionDto(a, now = new Date()) {
  const p = a.property;
  return {
    _id: String(a._id), startingPriceMinor: a.startingPriceMinor, currency: a.currency, deadline: a.deadline,
    status: a.winner ? 'closed' : a.deadline <= now ? 'awaiting_result' : 'open',
    property: p && { _id: String(p._id), title: p.title, address: p.address, type: p.type, status: p.status },
    participants: a.applications.map(item => ({
      _id: String(item._id), status: item.status, createdAt: item.createdAt,
      applicant: item.applicant && { name: item.applicant.name, email: item.applicant.email }
    })),
    winner: a.winner ? String(a.winner) : null, closedAt: a.closedAt ?? null, createdAt: a.createdAt
  };
}

async function notifyAll(req, applications) {
  const sent = await Promise.all(applications.map(item => notifyApplicant(req.app.locals.sendMail, item)));
  return sent.every(Boolean);
}

export async function createAuction(req, res) {
  const input = parse(auctionInput, req.body);
  const officer = req.user.id;
  const property = await Property.findById(input.property).select('type currency');
  if (!property) throw new HttpError(404, 'Property not found.', 'NOT_FOUND');
  const participants = await Application.find({
    _id: { $in: input.applications }, property: input.property, type: property.type, status: 'under_review'
  }).select('applicant');
  const ineligible = () => new HttpError(409, 'Every participant needs an application under review for this property.', 'INVALID_PARTICIPANTS');
  if (participants.length !== input.applications.length) throw ineligible();
  participants.forEach(item => refuseOwn(item, officer));

  const _id = new mongoose.Types.ObjectId();
  if (!await reserveProperty(input.property, property.type, _id)) throw propertyTaken();
  const moved = [];
  try {
    await Auction.create({ ...input, _id, currency: property.currency, createdBy: officer });
    for (const id of input.applications) {
      const item = await moveApplication(id, 'under_review', 'auction', officer);
      if (!item) throw ineligible();
      moved.push(item);
    }
  } catch (error) {
    // The single MongoDB node has no transactions, so undo the completed steps in reverse order.
    await Application.updateMany({ _id: { $in: moved.map(item => item._id) }, status: 'auction' },
      { $set: { status: 'under_review' }, $pop: { history: 1 }, $inc: { __v: 1 } });
    await Auction.deleteOne({ _id });
    await releaseProperty(input.property, _id);
    throw error;
  }
  const notificationSent = await notifyAll(req, moved);
  res.status(201).json({ ...auctionDto(await withDetails(Auction.findById(_id))), notificationSent });
}

export async function recordWinner(req, res) {
  const id = requireId(req.params.id, 'auction ID');
  const { applicationId, note } = parse(winnerInput, req.body);
  const auction = await Auction.findById(id).populate('applications', 'applicant');
  if (!auction) throw missing();
  if (auction.deadline > new Date()) throw new HttpError(409, 'The result can be recorded after the deadline.', 'AUCTION_OPEN');
  if (!auction.applications.some(item => item._id.equals(applicationId))) {
    throw new HttpError(400, 'The winner must be a participant in this auction.', 'NOT_A_PARTICIPANT');
  }
  auction.applications.forEach(item => refuseOwn(item, req.user.id));

  // The first recorded winner is final. Repeating the same winner finishes an interrupted request.
  const chosen = await Auction.findOneAndUpdate({ _id: id, $or: [{ winner: null }, { winner: applicationId }] },
    [{ $set: {
      winner: new mongoose.Types.ObjectId(applicationId),
      closedBy: { $ifNull: ['$closedBy', new mongoose.Types.ObjectId(req.user.id)] },
      closedAt: { $ifNull: ['$closedAt', '$$NOW'] }
    } }], { returnDocument: 'after', updatePipeline: true });
  if (!chosen) throw new HttpError(409, 'Another winner has already been recorded.', 'AUCTION_CLOSED');

  const results = await Promise.all(chosen.applications.map(item => item.equals(applicationId)
    ? moveApplication(item, 'auction', 'approved', req.user.id, note)
    : moveApplication(item, 'auction', 'rejected', req.user.id, 'Another participant won the auction.')));
  const notificationSent = await notifyAll(req, results.filter(Boolean));
  res.json({ ...auctionDto(await withDetails(Auction.findById(id))), notificationSent });
}

async function listAuctions(req, res) {
  const items = await withDetails(Auction.find().sort({ createdAt: -1, _id: -1 }));
  res.json(items.map(item => auctionDto(item)));
}

async function getAuction(req, res) {
  const auction = await withDetails(Auction.findById(requireId(req.params.id, 'auction ID')));
  if (!auction) throw missing();
  res.json(auctionDto(auction));
}

export function auctionsRouter(sessions) {
  const router = Router();
  router.use(allow(sessions.authenticate, 'staff', 'admin'));
  router.post('/', createAuction);
  router.get('/', listAuctions);
  router.get('/:id', getAuction);
  router.patch('/:id/winner', recordWinner);
  return router;
}
