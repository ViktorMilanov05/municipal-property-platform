import mongoose from 'mongoose';
import { seedProperties } from './propertySeed.js';

try {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/municipal_properties', { serverSelectionTimeoutMS: 5000 });
  console.log('Sample data:', await seedProperties());
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
