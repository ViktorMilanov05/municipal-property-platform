import mongoose from 'mongoose';

export const PROPERTY_TYPES = ['rent', 'sale'];
export const PROPERTY_STATUSES = ['available', 'in_procedure', 'rented', 'sold', 'archived'];
export const CURRENCIES = ['EUR'];

export const fileSchema = new mongoose.Schema({
  name: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true, min: 1 },
  storageKey: { type: String, required: true },
  uploadedAt: { type: Date, default: Date.now }
});

const propertySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  address: { type: String, required: true, trim: true, maxlength: 250 },
  district: { type: String, required: true, trim: true, maxlength: 100 },
  coordinates: {
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 }
  },
  area: { type: Number, required: true, min: 0.01 },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  price: { type: Number, required: true, min: 0 },
  currency: { type: String, enum: CURRENCIES, default: 'EUR' },
  type: { type: String, enum: PROPERTY_TYPES, required: true },
  status: { type: String, enum: PROPERTY_STATUSES, default: 'available', required: true },
  actNumber: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 3000, default: '' },
  photos: { type: [fileSchema], default: [] },
  documents: { type: [fileSchema], default: [] }
}, { timestamps: true, optimisticConcurrency: true });

propertySchema.index({ status: 1, type: 1, category: 1 });
propertySchema.index({ district: 1, area: 1 });
propertySchema.index({ createdAt: -1, _id: -1 });
propertySchema.index({ actNumber: 1 });

export default mongoose.models.Property || mongoose.model('Property', propertySchema);
