import { mkdirSync, writeFileSync } from 'node:fs';
import { clusterCredentials } from './credentials.js';

mkdirSync('deploy/.secrets', { mode: 0o700 });
for (const [name, values] of Object.entries(clusterCredentials())) {
  const env = Object.entries(values).map(([field, value]) => field + '=' + value).join('\n');
  writeFileSync('deploy/.secrets/' + name, env + '\n', { mode: 0o600, flag: 'wx' });
}
