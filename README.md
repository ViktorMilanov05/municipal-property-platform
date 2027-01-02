# Municipal Properties

Municipal Properties is a teaching project for exploring properties that the City of Sofia offers for rent or sale. Anyone can filter listings by district, area or category, compare prices, see locations on a map and download public documents. Citizens save favourites, apply for a property and follow the decision. Staff maintain the catalog. Administrators also manage user roles.

The demo uses fictional records. Staff can create contracts from approved applications and record payments. Citizens can check their balances and due dates. Staff review applications and approve them directly or through an auction.

[Quick start](#quick-start) · [Demo accounts](#demo-accounts) · [All 48 endpoints](#http-endpoints) · [API examples and errors](docs/api.md) · [Kubernetes](deploy/README.md) · [Development](#development)

## Quick start

Run **one** of the following setups from the repository root. Each has its own database, uploaded files, demo passwords and test inbox. Use the exact `127.0.0.1` address for the setup you chose so that the browser origin and verification links match.

| Setup | Portal | Public catalog | Test inbox |
| --- | --- | --- | --- |
| Local Kubernetes | [Sign in](http://127.0.0.1:15050/login) | [Browse](http://127.0.0.1:15050/catalog) | [Mailpit](http://127.0.0.1:18025) |
| Docker Compose | [Sign in](http://127.0.0.1:5050/login) | [Browse](http://127.0.0.1:5050/catalog) | [Mailpit](http://127.0.0.1:8025) |

### Local Kubernetes

Install Node.js 24 with npm, Docker, [k3d](https://k3d.io/stable/) and `kubectl`. Start Docker and run this command to open the login page in your browser.

```sh
npm run launch
```

The launcher builds the app and creates, starts or reuses the dedicated `municipal-property-platform` cluster. It leaves your current `kubectl` context unchanged. It waits for MongoDB, Mailpit, the portal and the seed job, then opens both local ports before printing the links. Leave the terminal running. **Ctrl+C** closes the connections and preserves the cluster and data.

The Kubernetes API listens on `127.0.0.1:16443`. The default setup needs no public domain, Ingress, Cloudflare or host-side `npm ci`. Use `npm run k8s:up` to skip opening the browser or `npm run k8s:up -- --no-forward` to deploy only. See the [Kubernetes guide](deploy/README.md) for credentials and troubleshooting.

In Codex or Claude Code, open the repository and ask “Launch this project in my browser.” The [launch-portal skill](.agents/skills/launch-portal/SKILL.md) also supports `$launch-portal` in Codex and `/launch-portal` in Claude Code.

### Docker Compose

With Node.js 24, npm and Docker Compose installed, run the following commands on a fresh checkout.

```sh
npm ci
npm run setup
npm run infra
npm run seed
docker compose --env-file server/.env --profile web up --build -d --wait
```

- **Restart** with the last command alone. Stop with `docker compose --env-file server/.env --profile web down`. Adding `-v` deletes the named volumes and their data.
- **Keep `server/.env` private.** Setup creates it once with random credentials and mode `0600`. Generating new secrets does not update passwords in an existing database.
- **Seed only a demo database.** The seed creates missing accounts without changing existing roles or passwords. It loads six categories, 30 sample listings and two reserved garages with approved demo applications.

## Demo accounts

For Kubernetes, [retrieve the selected password](deploy/README.md#demo-passwords) from the `demo-credentials` Secret in `municipal-demo`. For Compose, look up the same key in `server/.env`.

| Account | Password key | What to try |
| --- | --- | --- |
| `citizen@municipal.test` | `SEED_CITIZEN_PASSWORD` | Save a property, apply with a PDF and open **My applications**. Open **Active sessions** and sign out another browser. |
| `staff@municipal.test` | `SEED_STAFF_PASSWORD` | Add a listing, upload a photo or edit a category. |
| `admin@municipal.test` | `SEED_ADMIN_PASSWORD` | Open **Users**, find a verified account and confirm a role change with your own password. |

To register a new **citizen**, choose **Create an account** and use a fictional email address. Open the latest message in the matching Mailpit inbox, follow the link within 30 minutes and enter the same password. Verification signs you in. Existing verified accounts keep their credentials. Password reset and password changes are outside the current scope.

### Try contracts and payments

1. Sign in as staff and open **Contracts → New contract**. The demo seed provides two approved applications for the demo citizen in Lozenets. Garage 1 is for rent and Garage 2 is for sale.
2. Select Garage 1. Set the rent to €100, choose the first of a month for the start and first due date, and end on the last day of the third month. **Review schedule** shows three installments totaling €300. Choose **Create contract** and check Mailpit.
3. Use **Record payment** on the first installment to record €40 already received. The remaining balance is €60 on that installment and €260 on the contract.
4. Sign in as the demo citizen and open **My contracts**. Check the receipt and remaining balance. An administrator can see the agreed rent in **Statistics** while the lease is active.

Running the seed again preserves signed contracts and payments. Each approved application can be used once.

## HTTP endpoints

These are the full paths on the portal origin. For example, `/catalog` opens the React page, while `GET /api/properties` returns JSON. The [API reference](docs/api.md) covers request bodies, filters, response formats, rate limits and a [login and profile example](docs/api.md#sign-in-and-read-your-profile).

**Public** requests need no session. **Signed in** means any verified user with an `Authorization: Bearer <accessToken>` header. **Staff** includes administrators. **Cookie** uses the browser's refresh cookie. All `POST`, `PATCH` and `DELETE` requests require `X-Requested-With: MunicipalPortal`.

### Accounts and sessions

| Method and path | Access | What it does |
| --- | --- | --- |
| `POST /api/auth/register` | Public | Starts a citizen registration and emails a confirmation link. |
| `POST /api/auth/verify` | Public | Checks the one-time token and password, activates the account and signs the user in. |
| `POST /api/auth/login` | Public | Checks a verified user's credentials and issues a five-minute JWT and a refresh cookie. |
| `POST /api/auth/refresh` | Cookie | Replaces the refresh cookie and issues a fresh JWT for the same session. |
| `POST /api/auth/logout` | Cookie | Ends the session identified by the cookie and clears it. |
| `GET /api/auth/me` | Signed in | Returns the caller's ID, name, email and current role. |
| `GET /api/auth/sessions` | Signed in | Lists the caller's active sessions and marks the current one. |
| `DELETE /api/auth/sessions/:id` | Signed in | Revokes one of the caller's sessions by its UUID, including on another device. |
| `POST /api/auth/revoke` | Signed in | Signs the caller out on every device, including this one. |

### Users and permissions

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/users` | Admin | Searches verified users by name or email, 20 per page. |
| `GET /api/users/:id` | Owner or admin | Returns one verified profile by user ID. Use `user.id` from login to read your own. |
| `PATCH /api/users/:id/role` | Admin | Confirms the administrator's password, changes another user's role and invalidates their sessions if the role changes. |

### Categories

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/categories` | Public | Lists categories alphabetically for filters and forms. |
| `POST /api/categories` | Staff | Creates a category with a unique name and optional description. |
| `PATCH /api/categories/:id` | Staff | Updates the name, description or both. |
| `DELETE /api/categories/:id` | Staff | Deletes an unused category. Archived listings still count as references. |

### Properties and files

Public reads exclude archived listings. Staff can add `?scope=staff` to any of the three property reads to include them. **Listing files are public while the listing is visible.** Keep private applicant documents out of this catalog.

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/properties` | Public | Searches, filters and paginates listings, newest first. |
| `GET /api/properties/:id` | Public | Shows one listing with coordinates, category and file links. |
| `POST /api/properties` | Staff | Creates a listing with status `available`. |
| `PATCH /api/properties/:id` | Staff | Updates selected fields on an available listing. |
| `DELETE /api/properties/:id` | Staff | Archives an available or sold listing and keeps its records and files. |
| `POST /api/properties/:id/photos` | Staff | Adds one JPEG, PNG or WebP image to an available listing. |
| `POST /api/properties/:id/documents` | Staff | Adds one public PDF to an available listing. |
| `GET /api/properties/:id/files/:fileId` | Public | Serves a photo inline or downloads a PDF for a visible listing. |

### Favourites and applications

**Citizen** excludes staff and administrators. Application documents are private to the applicant and staff.

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/watchlist` | Citizen | Lists the caller's saved properties, without archived ones. |
| `POST /api/watchlist/:propertyId` | Citizen | Saves a property. Repeating it changes nothing. |
| `DELETE /api/watchlist/:propertyId` | Citizen | Removes a saved property. |
| `POST /api/applications` | Citizen | Applies for an available property. |
| `GET /api/applications/mine` | Citizen | Lists the caller's applications with status, history and documents. |
| `POST /api/applications/:id/documents` | Citizen | Adds a PDF to the caller's own application before review starts. |
| `GET /api/applications/:id/documents/:documentId` | Applicant or staff | Downloads a private application document. |
| `GET /api/applications` | Staff | Lists applications with status, type and property filters. |
| `GET /api/applications/:id` | Staff | Returns the applicant, documents and history with officers. |
| `PATCH /api/applications/:id/status` | Staff | Starts a review, approves or rejects. |

### Auctions

| Method and path | Access | What it does |
| --- | --- | --- |
| `POST /api/auctions` | Staff | Opens an auction for two or more applications under review. |
| `GET /api/auctions` | Staff | Lists auctions, newest first. |
| `GET /api/auctions/:id` | Staff | Returns one auction with its participants. |
| `PATCH /api/auctions/:id/winner` | Staff | Records the winner after the deadline. |

### Contracts and payments

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/contracts/eligible` | Staff | Lists approved applications for reserved properties. |
| `POST /api/contracts/preview` | Staff | Calculates the payment schedule. |
| `POST /api/contracts` | Staff | Creates a contract and updates the property status. |
| `GET /api/contracts` | Staff | Lists contract summaries. |
| `GET /api/contracts/mine` | Citizen | Lists the caller's contracts. |
| `GET /api/contracts/:id` | Owner or staff | Returns the contract, installments and receipts. |
| `PATCH /api/contracts/:id/payments/:paymentId` | Staff | Records a partial or full payment. |

### Statistics

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/stats` | Admin | Shows property totals, monthly rent and six months of application counts on the [Statistics page](docs/api.md#statistics). |

### Health checks

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /healthz` | Public | Checks that the Express process can respond. |
| `GET /readyz` | Public | Checks MongoDB connectivity and returns `503` when the app cannot serve database requests. |

## How the system fits together

One Node.js process serves the built React app and Express API on the same origin. MongoDB stores users, sessions, categories, properties, favourites, applications and file metadata. Private contracts and payment schedules are embedded in property records. Uploaded files live on a separate volume. Nodemailer sends verification and contract messages to the local Mailpit inbox.

```mermaid
flowchart LR
  Browser["Browser"] -->|Pages and API requests| Portal["Express + React"]
  Portal -->|Accounts and listings| DB[("MongoDB")]
  Portal -->|Photos and PDFs| Files[("Upload volume")]
  Portal -->|SMTP| Mail["Mailpit"]
  Browser -->|Read test mail| Mail
  Browser -->|Map tiles| Tiles["OpenStreetMap"]
```

The first team module covers accounts, authorization, navigation, shared API and email services, and deployment. The second provides the property catalog and map. The third adds the home page, property page, favourites and application submission. The fourth adds [application review and auctions](docs/review-bg.md). The [Bulgarian handoff PDF](docs/project-bg.pdf) and [editable source](docs/project-bg.html) include project diagrams and the wider team plan.

| Source | Responsibility |
| --- | --- |
| [Express app](server/src/app.js) and [server](server/src/server.js) | Middleware, route registration, probes, static files and shutdown |
| [Routes](server/src/routes), [services](server/src/services) and [models](server/src/models) | HTTP handlers, validation, sessions, storage and data schemas |
| [Seed script](server/src/seed/seed.js) | Demo accounts, categories and listings |
| [React entry point](client/src/main.jsx) and [pages](client/src/pages) | Navigation, public screens and role-specific tools |
| [API client](client/src/api/client.js) | Request headers, session renewal and retry handling |
| [Scripts](scripts) and [Kubernetes manifests](deploy) | Credentials, deployment, readiness and browser launch |

## Development

After the Compose setup, stop the web container with `docker compose --env-file server/.env --profile web stop portal`. Run `npm run infra`, then `npm run dev:server` and `npm run dev:client` in separate terminals. Open [Vite](http://127.0.0.1:5173), which proxies `/api` to Express.

For a single local Node process, run `npm run build` and then `npm start` on port 5050. Local Node uses `server/uploads` and Docker uses a separate volume. Use one upload directory consistently with a given database.

| Command | Purpose |
| --- | --- |
| `npm run test:unit` | Runs only the server, client and launcher unit tests. |
| `npm run test:integration` | Runs the separate HTTP suite with real MongoDB and Mailpit in an isolated Docker Compose project. |
| `npm run build` | Builds the React client for Express. |
| `npm audit` | Reviews dependency advisories. |
| `kubectl kustomize deploy-demo` and `kubectl kustomize deploy` | Render the local and manual configurations without applying them. |

The [integration suite](server/test/auth.integration.test.js) covers registration in MongoDB, email verification, bearer access, user permissions, role changes, token rotation and rejection of revoked credentials. It uses temporary keys and loopback ports, requires Docker Compose and cleans up its own containers, network and volumes. It runs independently of Kubernetes, `server/.env` and the demo accounts.

### Troubleshooting

- **Startup** — Check `docker compose --env-file server/.env --profile web ps` and `docker compose --env-file server/.env --profile web logs --tail 30 portal`, or use the [Kubernetes diagnostics](deploy/README.md#troubleshooting).
- **403** — Check the browser origin, account role and required header for writes. For example, a staff account gets `403` when listing users.
- **429** — Wait for the interval in `Retry-After` before retrying.
- **503 during registration** — Check Mailpit, then register again. The mail service has no automatic retry queue.

### Sofia illustration and map

Choose **City Center**, **Oborishte** or **Lozenets** on the login or registration screen to open a filtered catalog such as `/catalog?district=City+Center`. Choose **Clear** to see all districts. The sun and moon switch the illustration between day and night. Reduced motion disables the transitions and tilt.

The catalog map loads OpenStreetMap tiles over the internet. Hover over a listing or focus it with the keyboard to highlight its marker. Select either the row or the marker for details, then press **Esc** or choose **Close**.

The browser loads two bundled WebP images. To change the illustration, edit the [Sofia model](art/sofia.py) and render both views with Blender 5 from the repository root.

```sh
blender --background --factory-startup --offline-mode --python-exit-code 1 --python art/sofia.py -- client/src/sofia-day.webp day
blender --background --factory-startup --offline-mode --python-exit-code 1 --python art/sofia.py -- client/src/sofia-night.webp night
```
