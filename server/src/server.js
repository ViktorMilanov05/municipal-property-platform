import mongoose from 'mongoose';
import { createApp } from './app.js';
import { readConfig } from './config.js';

const config = readConfig();
const app = createApp(config);
try {
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const server = app.listen(config.PORT, config.HOST, error => {
    if (error) {
      console.error('Cannot listen:', error.code);
      process.exitCode = 1;
      return mongoose.disconnect();
    }
    console.info('Municipal Properties:', config.CLIENT_ORIGIN);
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  function stop() {
    server.close(() => mongoose.disconnect());
    setTimeout(() => server.closeAllConnections(), 10_000).unref();
  }
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
} catch (error) {
  console.error('Database initialization failed:', error.name, error.code);
  await mongoose.disconnect();
  process.exitCode = 1;
}
