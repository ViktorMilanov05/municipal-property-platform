import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { localContext, projectContext } from './k8s-cluster.js';
import { forwardPorts } from './k8s-forward.js';
import { ensureCredentials } from './credentials.js';
import { waitForRollout } from './k8s-status.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const namespace = 'municipal-demo';
const dependencies = ['statefulset/mongo', 'deployment/mailpit'];
const workloads = [...dependencies, 'deployment/portal', 'job/demo-seed'];

function run(command, args, input, sensitive = false) {
  const result = spawnSync(command, args, {
    cwd: root, encoding: 'utf8', input, stdio: ['pipe', 'pipe', sensitive ? 'ignore' : 'inherit']
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(sensitive ? 'Cannot create demo Secrets. Check access to the namespace.' :
      command + ' ' + args[0] + ' failed.');
  }
  return result.stdout.trim();
}

function localImage(context) {
  if (!/^(docker-desktop|minikube|(?:kind|k3d)-[\w.-]+)$/.test(context)) {
    throw new Error('Supply --image <registry/repository:tag> for this Kubernetes context.');
  }
  console.error('Building the portal image…');
  const id = run('docker', ['build', '--quiet', '.']);
  if (!/^sha256:[a-f0-9]{64}$/.test(id)) throw new Error('Docker did not return an image ID.');
  const image = 'municipal-property-platform:' + id.slice(7, 23);
  run('docker', ['tag', id, image]);
  if (context.startsWith('kind-')) run('kind', ['load', 'docker-image', image, '--name', context.slice(5)]);
  if (context.startsWith('k3d-')) run('k3d', ['image', 'import', image, '--cluster', context.slice(4)]);
  if (context === 'minikube') run('minikube', ['image', 'load', image, '--profile', context]);
  return image;
}

async function main() {
  const { values } = parseArgs({ options: {
    context: { type: 'string' }, image: { type: 'string' }, timeout: { type: 'string', default: '600' },
    'no-forward': { type: 'boolean' }, open: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }
  } });
  if (values.help) {
    console.log('Creates or reuses the dedicated local ' + projectContext + ' cluster by default.');
    console.log('npm run k8s:up -- [--context NAME] [--image REPO:TAG] [--timeout SECONDS] [--open | --no-forward]');
    return;
  }
  if (values.open && values['no-forward']) throw new Error('--open requires local port forwarding.');
  if (!/^[1-9]\d{0,4}$/.test(values.timeout)) throw new Error('Use a timeout of 1–99999 seconds.');
  if (values.image !== undefined && !/^[\w./:-]+(?::[\w.-]+|@sha256:[a-f0-9]{64})$/.test(values.image)) {
    throw new Error('Specify an image with an explicit version tag or digest.');
  }
  const context = values.context ?? projectContext;
  if (!context.trim() || /[\r\n]/.test(context)) throw new Error('Select a Kubernetes context.');
  const flags = [...localContext(run, context), '-n', namespace];
  const kube = (args, input, sensitive) =>
    run('kubectl', [...flags, '--request-timeout=15s', ...args], input, sensitive);
  console.error('Kubernetes context ' + context + ' · namespace ' + namespace);

  // A local no-op patch emits one JSON object per manifest without an extra YAML dependency.
  const manifests = run('kubectl', ['patch', '--local', '-k', 'deploy-demo', '--type=merge',
    '--patch={}', '-o', 'jsonpath={@}{"\\n"}']).split('\n').map(line => JSON.parse(line));
  const ns = manifests.find(m => m.kind === 'Namespace');
  const current = kube(['get', 'namespace/' + namespace, '--ignore-not-found', '-o', 'json']);
  if (current && JSON.parse(current).metadata.labels?.['app.kubernetes.io/managed-by'] !== namespace) {
    throw new Error('Refusing to modify an unrelated namespace named ' + namespace);
  }
  const image = values.image || localImage(context);
  const app = manifests.find(m => m.kind === 'Deployment' && m.metadata.name === 'portal');
  const job = manifests.find(m => m.kind === 'Job');
  for (const resource of [app, job]) {
    const container = resource.spec.template.spec.containers[0];
    container.image = image;
    if (!values.image) container.imagePullPolicy = 'Never';
  }
  if (!current) kube(['create', '-f', '-'], JSON.stringify(ns));
  ensureCredentials(kube);
  const core = manifests.filter(m => ![ns, app, job].includes(m));
  core.sort((a, b) => Number(b.kind === 'NetworkPolicy') - Number(a.kind === 'NetworkPolicy'));
  kube(['apply', '-f', '-'], JSON.stringify({ apiVersion: 'v1', kind: 'List', items: core }));
  const deadline = Date.now() + Number(values.timeout) * 1000;
  const snapshot = resources => JSON.parse(kube(['get', ...resources, '-o', 'json'])).items;
  await waitForRollout(dependencies, snapshot, deadline);
  // A completed seed Job is immutable and must not run again on app upgrades.
  if (!kube(['get', 'job/demo-seed', '--ignore-not-found', '-o', 'name'])) {
    kube(['create', '-f', '-'], JSON.stringify(job));
  }
  kube(['apply', '-f', '-'], JSON.stringify(app));
  await waitForRollout(workloads, snapshot, deadline);
  if (values['no-forward']) {
    console.log('Municipal Properties is ready in ' + namespace + '. MongoDB, Mailpit and portal are available. Seed completed.');
    return;
  }
  await forwardPorts(flags, values.open);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
