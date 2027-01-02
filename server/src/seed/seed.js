import mongoose from 'mongoose';
import User, { roles } from '../models/User.js';
import { hashPassword, checkStrength } from '../services/password.js';
import { parse, registration } from '../services/validation.js';
import { seedProperties } from './propertySeed.js';
import { seedContractExamples } from './contractExamples.js';

async function seed() {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Sample data is disabled.');
  }
  const accounts = roles.map(role => {
    const data = parse(registration, {
      name: 'Demo ' + role,
      email: role + '@municipal.test',
      password: process.env['SEED_' + role.toUpperCase() + '_PASSWORD']
    });
    checkStrength(data);
    return { ...data, role };
  });
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await User.init();
  for (const { email, name, password, role } of accounts) {
    const passwordHash = await hashPassword(password);
    await User.updateOne({ email }, { $setOnInsert: { name, email, passwordHash, role, verified: true } },
      { upsert: true, timestamps: false });
  }
  console.info('Sample data:', await seedProperties());
  await seedContractExamples();
}
try {
  await seed();
} catch (error) {
  console.error('Seed failed. Check demo settings and MongoDB.', error.name, error.code);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
