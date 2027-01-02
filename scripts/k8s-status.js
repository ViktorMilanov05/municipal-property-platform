import { setTimeout as sleep } from 'node:timers/promises';

export function rolloutReady({ kind, metadata, spec, status = {} }) {
  if (metadata.deletionTimestamp) return false;
  const conditions = status.conditions ?? [];
  if (kind === 'Job') {
    if (conditions.some(c => ['Failed', 'FailureTarget'].includes(c.type) && c.status === 'True')) {
      throw new Error('Job/' + metadata.name + ' failed. Check its pod logs.');
    }
    return conditions.some(c => c.type === 'Complete' && c.status === 'True');
  }

  if (!(status.observedGeneration >= metadata.generation)) return false;
  if (conditions.some(c => c.reason === 'ProgressDeadlineExceeded' && c.status === 'False')) {
    throw new Error(kind + '/' + metadata.name + ' exceeded its rollout deadline.');
  }
  const count = spec.replicas;
  if (!count || status.readyReplicas !== count || status.updatedReplicas !== count) return false;
  if (kind === 'StatefulSet') {
    return !!status.updateRevision && status.currentRevision === status.updateRevision;
  }
  return kind === 'Deployment' && status.availableReplicas === count && status.replicas === count;
}

export async function waitForRollout(resources, getItems, deadline) {
  let last;
  while (Date.now() < deadline) {
    const items = getItems(resources);
    const pending = resources.filter(name => {
      const current = items.find(item => item.kind.toLowerCase() + '/' + item.metadata.name === name);
      return !current || !rolloutReady(current);
    }).join(', ');
    if (!pending) return;
    if (pending !== last) console.error('Waiting for ' + pending);
    last = pending;
    await sleep(Math.min(2500, Math.max(0, deadline - Date.now())));
  }
  throw new Error('Timed out waiting for ' + (last || resources.join(', ')));
}
