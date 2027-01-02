import mongoose from 'mongoose';
import { CURRENCIES } from './Property.js';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema({
  property: { type: ObjectId, ref: 'Property', required: true },
  startingPriceMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  currency: { type: String, enum: CURRENCIES, required: true },
  deadline: { type: Date, required: true },
  applications: [{ type: ObjectId, ref: 'Application', required: true }],
  createdBy: { type: ObjectId, ref: 'User', required: true },
  // Set once, together. A missing winner means the result has not been recorded.
  winner: { type: ObjectId, ref: 'Application' },
  closedBy: { type: ObjectId, ref: 'User' },
  closedAt: Date
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ applications: 1 });
schema.index({ createdAt: -1, _id: -1 });

export default mongoose.model('Auction', schema);
