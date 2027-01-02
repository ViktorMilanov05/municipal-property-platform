import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import childProcess from 'node:child_process';
import { PassThrough } from 'node:stream';
import { setImmediate } from 'node:timers/promises';
import { clusterCredentials, ensureCredentials } from '../credentials.js';
import { rolloutReady, waitForRollout } from '../k8s-status.js';
import { cluster, ensureCluster, localContext } from '../k8s-cluster.js';
import { forwardPorts } from '../k8s-forward.js';

function deployment(name) {
  return {
    kind: 'Deployment', metadata: { name, generation: 3 }, spec: { replicas: 1 },
    status: { observedGeneration: 3, replicas: 1, readyReplicas: 1, updatedReplicas: 1, availableReplicas: 1 }
  };
}

test('old, unavailable or terminating replicas cannot signal readiness', () => {
  const app = deployment('portal');
  assert.equal(rolloutReady(app), true);
  assert.equal(rolloutReady({ ...app, metadata: { ...app.metadata, deletionTimestamp: '2026-01-01T00:00:00Z' } }), false);
  for (const change of [{ observedGeneration: 2 }, { updatedReplicas: 0 }, { readyReplicas: 0 },
    { availableReplicas: 0 }, { replicas: 2 }]) {
    assert.equal(rolloutReady({ ...app, status: { ...app.status, ...change } }), false);
  }
  app.status.conditions = [{ reason: 'ProgressDeadlineExceeded', status: 'False' }];
  assert.throws(() => rolloutReady(app), /deadline/);
});

test('Mongo must be running the new StatefulSet revision', () => {
  const db = { ...deployment('mongo'), kind: 'StatefulSet' };
  db.status.currentRevision = 'a';
  db.status.updateRevision = 'b';
  assert.equal(rolloutReady(db), false);
  db.status.currentRevision = 'b';
  assert.equal(rolloutReady(db), true);
});

test('seed retries are allowed until a final failure or completion', () => {
  const job = { kind: 'Job', metadata: { name: 'demo-seed' }, status: { failed: 1, active: 1 } };
  assert.equal(rolloutReady(job), false);
  job.status.conditions = [{ type: 'Complete', status: 'True' }];
  assert.equal(rolloutReady(job), true);
  job.status.conditions = [{ type: 'Failed', status: 'True' }];
  assert.throws(() => rolloutReady(job), /demo-seed failed/);
});

test('the rollout needs all requested resources in one snapshot and respects the deadline', async t => {
  const app = deployment('portal');
  const mail = deployment('mailpit');
  const names = ['deployment/portal', 'deployment/mailpit'];
  await waitForRollout(names, () => [app, mail], Date.now() + 1000);
  t.mock.method(console, 'error', () => {});
  await assert.rejects(waitForRollout(names, () => [app], Date.now() + 20), /Timed out.*mailpit/);
});

test('credentials are unique per cluster and share only the application URI with the seed', () => {
  const { mongo, portal, demo } = clusterCredentials();
  assert.equal(demo.MONGO_URI, portal.MONGO_URI);
  assert.equal(new URL(portal.MONGO_URI).password, mongo.MONGO_APP_PASSWORD);
  assert.notEqual(portal.JWT_SECRET, portal.REFRESH_SECRET);
  assert.notEqual(clusterCredentials().portal.JWT_SECRET, portal.JWT_SECRET);
  assert.deepEqual(Object.keys(demo).sort(), ['MONGO_URI','SEED_ADMIN_PASSWORD','SEED_CITIZEN_PASSWORD','SEED_STAFF_PASSWORD']);
});

test('a fresh namespace gets three Secrets through stdin and the next run preserves them', t => {
  const create = t.mock.fn(() => '');
  ensureCredentials(create);
  const [args, stdin, sensitive] = create.mock.calls.at(-1).arguments;
  assert.deepEqual(args, ['create', '-f', '-']);
  assert.equal(sensitive, true);
  const names = JSON.parse(stdin).items.map(item => 'secret/' + item.metadata.name);
  assert.deepEqual(names, ['secret/mongo-credentials', 'secret/portal-credentials', 'secret/demo-credentials']);
  const existing = t.mock.fn(() => names.join('\n'));
  ensureCredentials(existing);
  assert.equal(existing.mock.callCount(), 1);
  assert.equal(existing.mock.calls[0].arguments[0][0], 'get');
});

test('missing Secrets cannot silently change credentials on an existing volume', () => {
  for (const existing of ['', 'secret/portal-credentials']) {
    assert.throws(() => ensureCredentials(([action, resource]) => {
      assert.equal(action, 'get');
      return resource.startsWith('pvc/') ? resource : existing;
    }), /Restore the original Secrets/);
  }
});

function fakeForwards(t, openBrowser = false) {
  const output = t.mock.method(console, 'log', () => {});
  const children = [];
  t.mock.method(childProcess, 'spawn', (file, args) => {
    assert.equal(file, 'kubectl');
    assert.ok(args.includes('--address=127.0.0.1'));
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), kill: t.mock.fn() });
    children.push(child);
    return child;
  });
  const browser = t.mock.method(childProcess, 'spawnSync', () => ({ status: 0 }));
  const result = forwardPorts([], openBrowser);
  return { output, children, result, browser };
}

test('access details appear once, only after both ports listen', async t => {
  const { children: [portal, mail], result, output, browser } = fakeForwards(t, true);
  portal.stdout.write('Forwarding from 127.0.0.1:15050 -> 5050\n');
  await setImmediate();
  assert.equal(output.mock.callCount(), 0);
  assert.equal(browser.mock.callCount(), 0);
  mail.stdout.write('Forwarding from 127.0.0.1:18025 -> 8025\n');
  await setImmediate();
  assert.equal(output.mock.callCount(), 1);
  assert.equal(browser.mock.callCount(), 1);
  assert.equal(browser.mock.calls[0].arguments[1].at(-1), 'http://127.0.0.1:15050/login');
  assert.match(output.mock.calls[0].arguments[0], /15050\/login/);
  portal.emit('exit', 1);
  await assert.rejects(result, /Lost portal/);
  assert.equal(mail.kill.mock.callCount(), 1);
});

test('a port conflict closes the other tunnel without printing success', async t => {
  const { children: [portal, mail], result, output, browser } = fakeForwards(t, true);
  portal.stdout.write('Forwarding from 127.0.0.1:15050 -> 5050\n');
  mail.emit('exit', 1);
  await assert.rejects(result, /Lost mailpit/);
  assert.equal(output.mock.callCount(), 0);
  assert.equal(browser.mock.callCount(), 0);
  assert.equal(portal.kill.mock.callCount(), 1);
});

test('normal Kubernetes startup leaves the browser alone', async t => {
  const { children: [portal, mail], result, browser } = fakeForwards(t);
  portal.stdout.write('Forwarding from 127.0.0.1:15050 -> 5050\n');
  mail.stdout.write('Forwarding from 127.0.0.1:18025 -> 8025\n');
  await setImmediate();
  assert.equal(browser.mock.callCount(), 0);
  mail.emit('exit', 1);
  await assert.rejects(result, /Lost mailpit/);
});

function clusterCommands(t, clusters) {
  t.mock.method(console, 'error', () => {});
  const run = t.mock.fn((command, args) => {
    if (command === 'docker') return 'unix:///var/run/docker.sock';
    if (args[1] === 'list') return JSON.stringify(clusters);
  });
  ensureCluster(run);
  return run.mock.calls.slice(2).map(call => call.arguments[1]);
}

test('creates only the dedicated loopback cluster and leaves kubeconfig untouched', t => {
  const commands = clusterCommands(t, [{ name: 'team-cluster' }]);
  assert.equal(commands.length, 1);
  const [args] = commands;
  assert.deepEqual(args.slice(0, 3), ['cluster', 'create', cluster]);
  assert.equal(args[args.indexOf('--api-port') + 1], '127.0.0.1:16443');
  assert.ok(args.includes('--kubeconfig-switch-context=false'));
  assert.ok(args.includes('--kubeconfig-update-default=false'));
});

test('reuses the running project cluster without changes', t => {
  assert.deepEqual(clusterCommands(t, [{ name: cluster, serversCount: 1, serversRunning: 1,
    agentsCount: 0, agentsRunning: 0 }]), []);
});

test('starts a stopped cluster without recreating it', t => {
  const commands = clusterCommands(t, [{ name: cluster, serversCount: 1, serversRunning: 0 }]);
  assert.equal(commands.length, 1);
  assert.deepEqual(commands[0].slice(0, 3), ['cluster', 'start', cluster]);
});

test('rejects remote Docker and Kubernetes targets before provisioning', () => {
  assert.throws(() => ensureCluster(() => 'ssh://example.org'), /local Docker/);
  assert.throws(() => localContext(() => 'https://staging.example.org', 'staging'), /local Kubernetes/);
  assert.deepEqual(localContext(() => 'https://127.0.0.1:6443', 'kind-local'), ['--context', 'kind-local']);
});
