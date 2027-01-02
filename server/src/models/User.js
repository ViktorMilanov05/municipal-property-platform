import mongoose from 'mongoose';

export const roles = ['citizen', 'staff', 'admin'];

const schema = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: roles, required: true, default: 'citizen' },
  authVersion: { type: Number, default: 0, required: true },
  verified: { type: Boolean, default: false },
  verificationHash: { type: String, select: false },
  pendingUntil: { type: Date, expires: 0 }
}, { timestamps: true });

export const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });
export default mongoose.model('User', schema);
