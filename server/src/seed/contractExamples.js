import Application from '../models/Application.js';
import Property from '../models/Property.js';
import User from '../models/User.js';
import Category from '../models/Category.js';

// Dedicated demo records allow the signing flow before the review module is ready.
export async function seedContractExamples() {
  const citizen = await User.findOne({ email: 'citizen@municipal.test', role: 'citizen', verified: true });
  const category = await Category.findOne({ normalizedName: 'garage' });
  if (!citizen || !category) return;
  for (const [type, suffix, price] of [['rent', '1', 100], ['sale', '2', 14500]]) {
    const propertyId = 'c0000000000000000000000' + suffix;
    const actNumber = 'DEMO-CONTRACT-' + suffix;
    const now = new Date();
    const property = await Property.findOneAndUpdate({ _id: propertyId }, { $setOnInsert: {
      actNumber, type, price, category: category._id, status: 'in_procedure',
      title: 'Garage ' + suffix + ' in Lozenets', address: 'Sofia, Lozenets, sample garage ' + suffix,
      district: 'Lozenets', coordinates: { lat: 42.673, lng: 23.323 }, area: 21,
      createdAt: now, updatedAt: now
    } }, { upsert: true, returnDocument: 'after', timestamps: false, runValidators: true });
    if (property.actNumber !== actNumber || property.status !== 'in_procedure' || property.type !== type) continue;
    await Application.updateOne({ _id: 'a0000000000000000000000' + suffix }, { $setOnInsert: {
      applicant: citizen._id, property: property._id, type, status: 'approved',
      message: 'Demo application for ' + property.title,
      history: ['submitted', 'under_review', 'approved'].map(status => ({ status, date: now })),
      createdAt: now, updatedAt: now
    } }, { upsert: true, timestamps: false, runValidators: true });
  }
}
