import mongoose from 'mongoose';
import { fileSchema, PROPERTY_TYPES } from './Property.js';

export const APPLICATION_STATUSES = ['submitted', 'under_review', 'auction', 'approved', 'rejected'];
// An approved application is left out: the property status blocks new ones until the lease ends.
export const ACTIVE_STATUSES = ['submitted', 'under_review', 'auction'];

const status = { type: String, enum: APPLICATION_STATUSES, required: true };
const schema = new mongoose.Schema({
  applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
  type: { type: String, enum: PROPERTY_TYPES, required: true },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  documents: { type: [fileSchema], default: [] },
  status: { ...status, default: 'submitted' },
  history: [{
    _id: false,
    status,
    date: { type: Date, default: Date.now },
    officer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, trim: true, maxlength: 1000, default: '' }
  }]
}, { timestamps: true, optimisticConcurrency: true });

// The database, not a prior read, guarantees one active application per citizen and property.
schema.index({ applicant: 1, property: 1 }, {
  unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUSES } }
});
schema.index({ applicant: 1, createdAt: -1 });
schema.index({ status: 1, createdAt: -1 });
schema.index({ property: 1, createdAt: -1 });

export default mongoose.model('Application', schema);
