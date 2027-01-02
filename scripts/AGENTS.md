# Local setup and deployment

Run commands from the repository root. `setup.js` creates the Compose environment once. `credentials.js` generates independent cluster credentials. `cluster-secrets.js` writes private files only for the manual deployment procedure.

## Dedicated cluster

1. `k8s-up.js` parses CLI options and renders the local overlay. `k8s-cluster.js` creates, starts or reuses the named k3d cluster with a temporary kubeconfig. Never fall back to the operator's current cluster.
2. Keep the loopback binding on 16443 and preserve existing Secrets and PVCs. A missing credential for an existing database requires recovery. Skip an existing seed Job on updates.
3. `k8s-status.js` waits for MongoDB and Mailpit, then checks all four resources in one snapshot. Require current generations and a completed seed Job. A failed Job or timeout must stop startup.
4. `k8s-forward.js` binds only 127.0.0.1. Print URLs after both listeners start. Only `--open` asks the OS to open the login URL. Ctrl+C stops forwarding and leaves workloads in place.

Keep `npm run launch` dependency-free on the host. Exercise changes with `node --test scripts/test/k8s.unit.test.js` from the root. Mock child processes and browser calls. Keep the two skill entries consistent with the CLI.
