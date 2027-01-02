import { randomBytes } from 'node:crypto';

const key = () => randomBytes(32).toString('hex');

export function clusterCredentials() {
  const app = key();
  const uri = 'mongodb://portal:' + app + '@mongo:27017/municipal';
  return {
    mongo: { MONGO_INITDB_ROOT_PASSWORD: key(), MONGO_APP_PASSWORD: app },
    portal: { MONGO_URI: uri, JWT_SECRET: key(), REFRESH_SECRET: key() },
    demo: { MONGO_URI: uri, SEED_ADMIN_PASSWORD: key(), SEED_STAFF_PASSWORD: key(), SEED_CITIZEN_PASSWORD: key() }
  };
}

export function ensureCredentials(kube) {
  const values = clusterCredentials();
  const names = Object.keys(values).map(name => 'secret/' + name + '-credentials');
  const existing = kube(['get', ...names, '--ignore-not-found', '-o', 'name']).split(/\s+/).filter(Boolean);
  if (names.every(name => existing.includes(name))) return;
  if (existing.length || kube(['get', 'pvc/data-mongo-0', '--ignore-not-found', '-o', 'name'])) {
    throw new Error('Incomplete cluster credentials. Restore the original Secrets for this database.');
  }
  const items = Object.entries(values).map(([name, stringData]) => ({
    apiVersion: 'v1', kind: 'Secret', metadata: { name: name + '-credentials' }, stringData
  }));
  kube(['create', '-f', '-'], JSON.stringify({ apiVersion: 'v1', kind: 'List', items }), true);
}
