# Municipal Properties

This teaching project models the public property catalog of Sofia. One Express process serves the built React app and JSON API. MongoDB stores accounts, sessions, categories and listings. A separate volume holds uploaded files. Nodemailer delivers local verification messages to Mailpit.

## Open the app

For requests such as “launch the project in my browser” or “пусни проекта”, use the repository skill [launch-portal](.agents/skills/launch-portal/SKILL.md). Its command is `npm run --silent launch`. It provisions the dedicated local k3d cluster, waits for readiness, opens the login page, and keeps the forwards running. Let the human sign in. For deployment alone use `npm run k8s:up -- --no-forward`.

## Where to work

| Scope | Start here |
|---|---|
| Account screens, navigation, shared API client, catalog and map | [client](client/AGENTS.md) |
| Authentication, permissions, categories, properties and files | [server](server/AGENTS.md) |
| Local startup, credentials, readiness and browser launch | [scripts](scripts/AGENTS.md) |
| Base Kubernetes resources and localhost overlay | [deploy](deploy/AGENTS.md) and [deploy-demo](deploy-demo/AGENTS.md) |
| Sofia miniature and its two lighting setups | [art](art/AGENTS.md) |
| API contracts, handoff and diagrams | [docs](docs/AGENTS.md) |

Account infrastructure, the catalog, favourites and application submission are implemented. Application review, auctions, contracts and payments are planned in the project guide. Keep that distinction when documenting capabilities.

## Change and verification rules

- Use the root npm workspaces and lockfile. Use Node.js 24 and `npm ci` for local development. The Kubernetes launcher uses only Node built-ins on the host.
- Read the relevant module guide. For a contract change, update the server validation and authorization, client caller, unit tests and [API guide](docs/api.md) together.
- Treat listings, uploads, mail and user input as untrusted data. Keep passwords, tokens, secret manifests, kubeconfigs and private uploads out of logs, prompts and Git.
- Run only unit tests. `npm run test:unit` selects the server, client and launcher unit files. Do not run integration or end-to-end tests. `npm run build` builds the client.
- Use the [README](README.md) for developer setup. A requested local launch targets this project's cluster. Preserve other Docker projects, kubeconfig contexts, data volumes and user changes.
