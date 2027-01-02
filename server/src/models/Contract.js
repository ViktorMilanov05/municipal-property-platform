import mongoose from 'mongoose';

const reference = ref => ({ type: mongoose.Schema.Types.ObjectId, ref, required: true });
const cents = { type: Number, min: 1, required: true, validate: Number.isSafeInteger };

const receipt = new mongoose.Schema({
  amountMinor: cents,
  paidOn: { type: String, required: true },
  recordedBy: reference('User'),
  recordedAt: { type: Date, default: Date.now }
}, { _id: false });

const installment = new mongoose.Schema({
  dueDate: { type: String, required: true },
  amountMinor: cents,
  receipts: [receipt]
});

// Stored on the property so signing and changing its status are one atomic write.
export const contractSchema = new mongoose.Schema({
  application: reference('Application'),
  citizen: reference('User'),
  citizenName: { type: String, required: true },
  createdBy: reference('User'),
  createdAt: { type: Date, default: Date.now },
  type: { type: String, enum: ['rent', 'sale'], required: true },
  currency: { type: String, enum: ['EUR'], required: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: function () { return this.type === 'rent'; } },
  amountMinor: cents,
  payments: [installment]
});
