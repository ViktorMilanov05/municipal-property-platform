// Standalone local development harness ONLY. The integrated project should mount the category and property routers instead.
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { createCategoryRouter } from './routes/categories.js';
import { createPropertyRouter } from './routes/properties.js';
import { catalogErrorHandler } from './middleware/catalogErrors.js';
import { HttpError } from './services/catalogValidation.js';

if (process.env.NODE_ENV === 'production' || process.env.DEMO_MODE !== 'true') {
  throw new Error('Standalone server is disabled. Set DEMO_MODE=true locally, or mount the routes with actual JWT authentication.');
}
const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5173' }));
app.use(express.json({ limit: '100kb' }));
// Temporary local access only. Person 1 will replace this with real authorization.
const requireStaff = (req, res, next) => {
  // Reject browser requests from other sites even in local mode.
  const origin = req.get('Origin');
  if (origin && origin !== (process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5173')) {
    return next(new HttpError(403, 'Origin not allowed.'));
  }
  next();
};
app.get('/api/health', (req, res) => res.json({ ok: true, demo: true }));
app.use('/api/categories', createCategoryRouter(requireStaff));
app.use('/api/properties', createPropertyRouter(requireStaff, process.env.UPLOAD_DIR));
app.use((req, res, next) => next(new HttpError(404, 'Route not found.', 'NOT_FOUND')));
app.use(catalogErrorHandler);
await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/municipal_properties', { serverSelectionTimeoutMS: 5000 });
const port = Number(process.env.PORT || 5050);
app.listen(port, '127.0.0.1', error => {
  if (error) {
    console.error('Cannot start the server:', error.message);
    process.exit(1);
  }
  console.log(`Server: http://127.0.0.1:${port}/api (local access without JWT)`);
});
