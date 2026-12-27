import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  normalizedName: { type: String, required: true, unique: true, select: false },
  description: { type: String, trim: true, maxlength: 500, default: '' }
}, { timestamps: true });

categorySchema.pre('validate', function () {
  if (typeof this.name === 'string') this.normalizedName = this.name.trim().toLowerCase();
});

export default mongoose.models.Category || mongoose.model('Category', categorySchema);
