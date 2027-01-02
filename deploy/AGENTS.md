# Base Kubernetes resources

The Kustomization in this directory defines the manual HTTPS variant for namespace `municipal`. The default launcher renders [the demo overlay](../deploy-demo/AGENTS.md) instead. Check changes to both variants with local `kubectl kustomize deploy` and `kubectl kustomize deploy-demo` from the root.

- `portal.yaml` hosts the React build and API together. Keep the Recreate strategy for its RWO upload volume and preserve distinct health and readiness probes.
- `database.yaml` and `mongo-init.js` initialize an authenticated single-node MongoDB StatefulSet. Initialization runs on an empty data volume. Updating a Secret alone cannot rotate a database password.
- `mailpit.yaml` handles local mail. `seed.yaml` is a one-time demo Job. The portal and Job do not need root MongoDB credentials.
- Review selectors, service ports and `network.yaml` together. Keep the restricted namespace, non-root security contexts and default-deny policies. Store real Secrets outside the tree.
