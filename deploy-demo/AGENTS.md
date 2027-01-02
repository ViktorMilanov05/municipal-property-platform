# Local Kubernetes overlay

This Kustomization reuses [the base manifests](../deploy/kustomization.yaml) in the separate `municipal-demo` namespace. It removes the public Ingress, blocks inbound pod traffic to the portal and sets the exact local browser origin with zero trusted proxy hops.

The launcher checks the namespace ownership label. Keep it aligned with `scripts/k8s-up.js`. Keep the portal origin on http://127.0.0.1:15050 in sync with `scripts/k8s-forward.js`. The mail UI is forwarded on 18025. Neither service needs a public address.

Render from the repository root using `kubectl kustomize deploy-demo`. The launcher handles image selection, credentials and sequencing. Applying this overlay alone omits those steps.
