# Running Municipal Properties on Kubernetes

[Project overview](../README.md) · [Demo passwords](#demo-passwords) · [Troubleshooting](#troubleshooting) · [API reference](../docs/api.md)

The default launcher runs the portal, MongoDB and a test mailbox on your machine. It uses the [localhost configuration](../deploy-demo/kustomization.yaml) in the `municipal-demo` namespace. It requires no public domain, Ingress or tunnel service.

## Start the local demo

Install Node.js 24 with npm, Docker, [k3d](https://k3d.io/stable/) and `kubectl`. Start Docker with a local socket. The first run downloads images and dependencies. The demo uses port `16443` for Kubernetes and ports `15050` and `18025` for the portal and inbox. From the repository root, run one command.

| Command | Result |
| --- | --- |
| `npm run launch` | Deploys the app, opens both local connections and launches the login page in your default browser. |
| `npm run k8s:up` | Deploys the same app and prints the local links. |
| `npm run --silent k8s:up -- --no-forward` | Waits for readiness and exits without opening ports. Useful for scripts. |

The launcher needs no host-side npm packages. You can also run `node scripts/k8s-up.js`. When using port forwarding, leave the terminal open. If the browser fails to open, follow the printed link.

| Local address | Purpose |
| --- | --- |
| [http://127.0.0.1:15050/login](http://127.0.0.1:15050/login) | Sign in or create a citizen account. |
| [http://127.0.0.1:15050/catalog](http://127.0.0.1:15050/catalog) | Browse properties without an account. The map fetches OpenStreetMap tiles over the internet. |
| [http://127.0.0.1:18025](http://127.0.0.1:18025) | Read local verification messages in Mailpit. |

Use `127.0.0.1` throughout the login and verification flow to match `CLIENT_ORIGIN`. Press **Ctrl+C** to close the connections and keep the data. To stop the cluster until the next launch, run the following command.

```sh
k3d cluster stop municipal-property-platform
```

## What the launcher waits for

1. **Cluster.** The launcher creates or reuses `municipal-property-platform` and restarts it if stopped. A new cluster runs one K3s server with Traefik disabled and a Kubernetes API on `127.0.0.1:16443`. Creation and startup have separate 180-second timeouts. A private temporary kubeconfig leaves your current context unchanged.
2. **Namespace and credentials.** The local configuration removes the public Ingress, blocks incoming portal traffic from other pods and uses HTTP on loopback with zero trusted proxy hops. The launcher refuses an unrelated namespace with the same name. On first use it generates three Secrets through standard input. Subsequent runs reuse the Secrets and persistent volumes.
3. **Infrastructure.** Docker builds the portal locally and k3d imports the image without publishing it. The launcher applies the infrastructure and waits for `statefulset/mongo` and `deployment/mailpit`.
4. **Application and sample data.** The launcher creates `job/demo-seed` if absent and applies `deployment/portal`. It checks all four resources every 2.5 seconds, including the rollout generation, ready replicas and seed completion. The portal's `/readyz` probe checks MongoDB. A completed seed job is preserved on upgrades.
5. **Access.** Once all four resources are ready, the launcher waits for both loopback connections before printing the links or opening the browser. With `--no-forward` it reports readiness immediately after the workload checks. Progress goes to standard error and the result goes to standard output. Failures produce a nonzero exit code.

The 600-second readiness timer starts after the launcher applies the infrastructure. Use `npm run k8s:up -- --timeout 900` to change it. `--open` requires port forwarding.

### Other local clusters and images

- `--context NAME` explicitly selects an existing local context. The launcher rejects remote Kubernetes API addresses. The cluster needs CoreDNS, NetworkPolicy support and a default StorageClass for two ReadWriteOnce volumes of 5 GiB and 2 GiB.
- Local image loading uses the corresponding kind, k3d or minikube command. Docker Desktop requires a shared image store. For other local contexts, supply `--image` with a trusted image accessible to the nodes and an explicit tag or SHA-256 digest.

## Demo passwords

In a **separate Bash or Zsh terminal**, select the dedicated cluster for this shell only. The file written by k3d grants administrative access. Keep it private and out of Git.

```sh
export KUBECONFIG="$(k3d kubeconfig write municipal-property-platform)"
kubectl config current-context
# k3d-municipal-property-platform
```

Confirm the context is `k3d-municipal-property-platform` before proceeding. If you specified a different local context at launch, use that context explicitly on each command instead.

Find the account and key in the [demo accounts table](../README.md#demo-accounts). The following command displays only the password for `citizen@municipal.test` in your terminal. Replace `CITIZEN` with `STAFF` or `ADMIN` for the other accounts. Keep passwords out of shared terminal sessions and screenshots.

```sh
kubectl -n municipal-demo get secret demo-credentials -o go-template='{{index .data "SEED_CITIZEN_PASSWORD" | base64decode}}{{"\n"}}'
```

## Troubleshooting

Use the same terminal and verified context as in [Demo passwords](#demo-passwords).

```sh
kubectl -n municipal-demo get deployments,statefulsets,jobs,pods,pvc
kubectl -n municipal-demo get events --sort-by=.metadata.creationTimestamp
kubectl -n municipal-demo logs job/demo-seed
```

| Symptom | Action |
| --- | --- |
| Pod stuck in `Pending` | Check PVC binding, the default StorageClass and available CPU and memory. |
| `ErrImageNeverPull` | Load the local image into the cluster nodes or specify a reachable image with `--image`. |
| Local port already in use | Free the conflicting local port and rerun the launcher. |
| Incomplete credentials | Restore the original Secrets from a protected copy. MongoDB initializes credentials only on an empty data volume. |
| Failed seed job | Inspect the job logs and fix the cause. For a terminally failed job, remove only that failed `job/demo-seed` in `municipal-demo` before retrying. |

## Optional manual HTTPS deployment

This section covers a separate teaching configuration with a domain in namespace `municipal`. The localhost launcher skips this configuration. Use synthetic data only.

### Prerequisites

- A default StorageClass for the 5 GiB database and 2 GiB upload volumes, a network plugin enforcing NetworkPolicy and CoreDNS labeled `k8s-app=kube-dns` in `kube-system`. Adjust the DNS egress rule for NodeLocal DNS.
- Traefik with class `traefik` in namespace `traefik`, HTTPS enforced at the edge, a request limit of about 11 MiB and one trusted proxy. Adjust [network.yaml](network.yaml) if the namespace differs. Block direct access to port 5050. Review IP limits and proxy trust if another proxy is added.
- Replace `portal.example.org` in [ingress.yaml](ingress.yaml) and [portal.yaml](portal.yaml) with the intended hostname and obtain its TLS certificate.
- Load `municipal-property-platform:0.1.0` into every node or configure `newName` and `newTag` in [kustomization.yaml](kustomization.yaml). Match the image architecture to the nodes. Use a new tag for each release. Completed Jobs keep their original template.

### Deploy manually

From the repository root, build the image, check the rendered manifests with `kubeconform` and verify the selected context.

```sh
docker build -t municipal-property-platform:0.1.0 .
kubectl kustomize deploy | kubeconform -strict -summary -kubernetes-version 1.35.0
kubectl config current-context
```

**The next commands modify the selected cluster.** Confirm the destination, distribute the image and replace the example certificate paths first. The credential generator refuses to overwrite an existing directory. Protect the generated files separately from the source code and local database.

```sh
node scripts/cluster-secrets.js
kubectl apply -f deploy/namespace.yaml
kubectl -n municipal create secret generic mongo-credentials --from-env-file=deploy/.secrets/mongo
kubectl -n municipal create secret generic portal-credentials --from-env-file=deploy/.secrets/portal
kubectl -n municipal create secret generic demo-credentials --from-env-file=deploy/.secrets/demo
kubectl -n municipal create secret tls portal-tls --cert=/path/to/fullchain.pem --key=/path/to/key.pem
kubectl apply -k deploy
kubectl -n municipal rollout status statefulset/mongo
kubectl -n municipal wait --for=condition=complete job/demo-seed --timeout=240s
kubectl -n municipal rollout status deployment/portal
kubectl -n municipal port-forward deployment/mailpit 8025:8025
```

Open [Mailpit](http://127.0.0.1:8025) through the port forward. Demo passwords for this manual deployment are in `deploy/.secrets/demo`. Mailpit has no public web service. The seed job receives the application database URI and demo passwords. The application uses a `portal` user with `readWrite` access to `municipal`. MongoDB retains its existing database passwords when a Kubernetes Secret changes.

## Operational limits

Startup and liveness call `/healthz`. Readiness calls `/readyz` and removes the portal from service if MongoDB becomes unavailable. On initial database connection failure the process exits and Kubernetes restarts it. The application enforces its own roles without Kubernetes API access.

The single portal replica uses `Recreate` to avoid overlapping writes to the upload volume, so upgrades briefly interrupt service. MongoDB runs on one node. Back up the database and uploaded files together, keep keys separately, enable encryption at rest for Secrets and restrict read, exec and port-forward permissions.

Before handling real municipal records, replace the demo job, demo credentials and Mailpit with an audited administrator setup and TLS-enabled SMTP. Configure SMTP egress, database TLS, key management and tested restore procedures. The example uses plain internal connections behind the TLS entry point. Multiple replicas would also need shared rate limiting and file storage.
