import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const cluster = 'municipal-property-platform';
export const projectContext = 'k3d-' + cluster;

export function ensureCluster(run) {
  const endpoint = run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']);
  if (!/^(unix|npipe):\/\//.test(endpoint)) {
    throw new Error('Select a local Docker socket before creating the project cluster.');
  }
  const clusters = JSON.parse(run('k3d', ['cluster', 'list', '--output', 'json']));
  const found = clusters?.find(item => item.name === cluster);
  const wait = ['--wait', '--timeout', '180s'];
  if (!found) {
    console.error('Creating local cluster ' + cluster + '…');
    run('k3d', ['cluster', 'create', cluster, '--image', 'rancher/k3s:v1.35.12-k3s1',
      '--api-port', '127.0.0.1:16443', '--k3s-arg', '--disable=traefik@server:0',
      '--kubeconfig-update-default=false', '--kubeconfig-switch-context=false', ...wait]);
  } else if (found.serversRunning < found.serversCount || found.agentsRunning < found.agentsCount) {
    console.error('Starting local cluster ' + cluster + '…');
    run('k3d', ['cluster', 'start', cluster, ...wait]);
  }
}

export function localContext(run, context) {
  const flags = ['--context', context];
  if (context === projectContext) {
    ensureCluster(run);
    const dir = mkdtempSync(join(tmpdir(), 'municipal-kube-'));
    const path = join(dir, 'config');
    process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(path, run('k3d', ['kubeconfig', 'get', cluster]), { flag: 'wx', mode: 0o600 });
    flags.push('--kubeconfig', path);
  }
  const server = run('kubectl', [...flags, 'config', 'view', '--minify', '-o', 'jsonpath={.clusters[0].cluster.server}']);
  const host = new URL(server).hostname;
  if (!['127.0.0.1', 'localhost', '[::1]', 'kubernetes.docker.internal'].includes(host)) {
    throw new Error('The demo requires a local Kubernetes API. Omit --context to use the project cluster.');
  }
  return flags;
}
