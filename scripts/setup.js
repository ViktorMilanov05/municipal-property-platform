import { randomBytes } from 'node:crypto';
import { writeFileSync, readFileSync } from 'node:fs';

const key = () => randomBytes(32).toString('hex');
const password = () => randomBytes(18).toString('base64url');
const db = key();
const env = readFileSync('server/.env.example', 'utf8')
  .replace('REPLACE', db)
  .replace('JWT_SECRET=', 'JWT_SECRET=' + key())
  .replace('REFRESH_SECRET=', 'REFRESH_SECRET=' + key())
  .replace('ALLOW_DEMO_SEED=false', 'ALLOW_DEMO_SEED=true')
  .replace(/SEED_\w+_PASSWORD=/g, field => field + password());
writeFileSync('server/.env', env + 'MONGO_APP_PASSWORD=' + db + '\nMONGO_ROOT_PASSWORD=' + key() + '\n',
  { mode: 0o600, flag: 'wx' });
console.info('Created server/.env with local secrets and three random demo passwords.');
