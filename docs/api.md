# Municipal Properties API

[System overview and setup](../README.md) · [Authentication](#accounts-and-sessions) · [Users](#users) · [Categories](#categories) · [Properties](#properties) · [Favourites and applications](#favourites-and-applications) · [Application review and auctions](#application-review-and-auctions) · [Contracts and payments](#contracts-and-payments) · [Statistics](#statistics) · [Health checks](#health-checks) · [Errors](#errors) · [Rate limits](#rate-limits)

The Express server hosts the React app and API on the same origin. Use `http://127.0.0.1:15050` with local Kubernetes or `http://127.0.0.1:5050` with Docker Compose. The tables include the full path of each endpoint. Replace parameters such as `:id` with actual values.

## Request conventions

| When | What to send |
| --- | --- |
| Any `POST`, `PATCH` or `DELETE`, including login, refresh and uploads | `X-Requested-With: MunicipalPortal` |
| A protected request | `Authorization: Bearer <accessToken>` with the JWT from login, verification or refresh |
| A JSON body | `Content-Type: application/json` and an uncompressed object of at most 32 KiB |
| A file upload | `multipart/form-data` with a single part named `file`. Let the client set the boundary. |
| Refresh or logout | The refresh cookie for this session. Browsers send it automatically on same-origin requests. |

The server checks any supplied `Origin` against `CLIENT_ORIGIN`, including scheme and port. The browser client uses same-origin credentials. Non-browser clients can omit `Origin` and should keep a private cookie jar. A write header alone grants no account privileges.

User, category, property, application and file IDs are 24-character hexadecimal MongoDB ObjectIds. A session ID is a UUID v4. User profiles use `id`, while catalog objects use `_id`. Successful `202` and `204` responses have an empty body.

## Sign in and read your profile

Use a [verified demo account](../README.md#demo-accounts). The examples below show the HTTP messages with placeholders. Keep credentials and tokens out of logs and version control.

**1. Sign in** with the email address and its generated password.

```http
POST /api/auth/login HTTP/1.1
Host: 127.0.0.1:15050
Content-Type: application/json
X-Requested-With: MunicipalPortal

{"email":"citizen@municipal.test","password":"<demo password>"}
```

A successful login returns `200` and sets an HttpOnly refresh cookie. Verification and refresh return the same JSON structure.

```json
{
  "accessToken": "<JWT>",
  "expiresIn": 300,
  "sessionId": "<session-uuid>",
  "user": {
    "id": "<user-id>",
    "name": "Demo citizen",
    "email": "citizen@municipal.test",
    "role": "citizen"
  }
}
```

**2. Read your profile.** Substitute `user.id` in the path and `accessToken` in the header. The response is the `user` object above. `GET /api/auth/me` is a shortcut when you need only your own profile.

```http
GET /api/users/<user-id> HTTP/1.1
Host: 127.0.0.1:15050
Authorization: Bearer <JWT>
```

**3. Refresh the session.** Use the latest cookie from `Set-Cookie`. Save its replacement after every successful refresh. Sending two simultaneous refreshes with the same cookie can end the session.

```http
POST /api/auth/refresh HTTP/1.1
Host: 127.0.0.1:15050
X-Requested-With: MunicipalPortal
Cookie: refresh=<current-cookie-value>
```

**4. Sign out a device.** Use the `sessionId` from login or the `id` from the active sessions list. Revoking your current session makes its JWT and refresh cookie unusable. Subsequent requests with either credential return `401 SESSION_INVALID`. For suspected theft, use `POST /api/auth/revoke` to sign out everywhere.

```http
DELETE /api/auth/sessions/<session-uuid> HTTP/1.1
Host: 127.0.0.1:15050
Authorization: Bearer <JWT>
X-Requested-With: MunicipalPortal
```

## Accounts and sessions

| Method and path | Credentials and input | Success and effect |
| --- | --- | --- |
| `POST /api/auth/register` | Public. JSON `name`, `email`, `password` | `202`. Saves a pending citizen and sends a confirmation link. An already verified address gets the same response and remains unchanged. |
| `POST /api/auth/verify` | Public. JSON `token`, `password` | `200`. Consumes the confirmation token, verifies the account and opens a session. |
| `POST /api/auth/login` | Public. JSON `email`, `password` | `200`. Opens a session for a verified user. A wrong password or unverified account returns `401 INVALID_CREDENTIALS`. |
| `POST /api/auth/refresh` | Refresh cookie, empty body | `200`. Rotates the cookie and issues a new access token. The session ID and original expiry stay fixed. |
| `POST /api/auth/logout` | Refresh cookie, empty body | `204`. Revokes the identified session and clears the local cookie. Also succeeds when the cookie is absent. |
| `GET /api/auth/me` | Bearer JWT | `200`. Returns `{ id, name, email, role }` for the caller. |
| `GET /api/auth/sessions` | Bearer JWT | `200`. Lists the caller's live sessions by most recently updated, each with `id`, `createdAt`, `updatedAt`, `expiresAt` and `current`. |
| `DELETE /api/auth/sessions/:id` | Bearer JWT and a session UUID | `204`. Revokes one owned session. A missing or foreign session is a no-op. Revoking the current one also clears the cookie. |
| `POST /api/auth/revoke` | Bearer JWT, empty body | `204`. Increments the caller's account version, invalidates every existing session and clears the cookie. |

### Registration and verification

- Send exactly the documented fields. Public registration always creates a `citizen`. A supplied `role` is rejected.
- Use a name of 2–100 characters starting with a letter. Letters, combining marks, spaces, periods, apostrophes and hyphens are accepted. Names are trimmed and normalized. Emails are trimmed, lowercased and limited to 254 characters.
- Choose at least 15 characters, counting after trimming outer whitespace, and at most 72 UTF-8 bytes for the full password. The original password is preserved for hashing. The local zxcvbn score must be at least 3 out of 4. The estimator considers the supplied name and email and has a limited local dictionary.
- The verification link points to `/verify#<token>`. Use the 43 characters after `#` and the password chosen at registration. The token comes from 32 random bytes. MongoDB stores its SHA-256 digest with a 30-minute deadline. Registering again for a pending account replaces the earlier request.
- A mail delivery failure returns `503 MAIL_UNAVAILABLE`. Check Mailpit and register again. There is no password reset or change endpoint.

### Token lifetime and revocation

The React client keeps its five-minute access token in memory. The server verifies the HS256 signature, issuer `municipal-property-platform`, audience `municipal-api` and expiry. The JWT identifies the user (`sub`), session (`sid`) and token (`jti`). Each protected request also looks up a live session and a verified account with a matching `authVersion`. The server reads the current role from MongoDB.

The refresh credential travels in a host-only, HttpOnly, SameSite=Strict cookie. Local HTTP uses `refresh` with path `/api/auth`. HTTPS uses `__Host-refresh` with `Secure` and path `/`. A session lasts at most seven days from login.

MongoDB stores a SHA-256 digest of the current refresh credential. The server authenticates the `UUID.random.HMAC` value with a separate key and atomically replaces the matching digest. Reuse of an authentic older credential revokes that session, including its latest token pair. If a password is compromised, session revocation alone cannot prevent a fresh login.

The [React client](../client/src/api/client.js) shares in-flight refreshes and uses Web Locks across tabs when available. It retries an authenticated request once after `SESSION_INVALID` only if the session ID is unchanged. Losing a refresh response or racing refreshes across tabs without Web Locks can require a new login.

## Users

Every endpoint here requires a bearer JWT. User profiles expose only `id`, `name`, `email` and `role`.

| Method and path | Access and input | Success and effect |
| --- | --- | --- |
| `GET /api/users` | Admin. Optional `q` and `page` | `200`. Returns `{ items, total, page, totalPages }` for verified accounts, 20 per page, sorted by descending ID. |
| `GET /api/users/:id` | The account owner or an admin. User ID in the path | `200`. Returns one verified profile. |
| `PATCH /api/users/:id/role` | Admin. JSON `role` and the acting administrator's `password` | `200`. Returns the target profile. Changing the role invalidates that user's existing sessions and records an audit event. |

The directory matches `q` literally against names and emails, ignoring case. Search text is limited to 80 characters and `page` ranges from 1 to 99,999, defaulting to 1.

For a profile request, a missing or invalid JWT returns `401`. With valid authentication, a malformed ID returns `400`. A citizen or staff member requesting a different valid ID receives `403` before the lookup. An administrator receives `404` for a missing or unverified account.

Valid roles are `citizen`, `staff` and `admin`. Administrators cannot change their own role. A failed password check or self-change returns `403`. Keeping the same role preserves the user's sessions. A concurrent account change can return `409`. Reload before retrying.

## Categories

Staff operations require a bearer JWT for `staff` or `admin`. A category contains `{ _id, name, description }`.

| Method and path | Access and input | Success and effect |
| --- | --- | --- |
| `GET /api/categories` | Public | `200`. Returns an array sorted by name. |
| `POST /api/categories` | Staff. JSON `name` and optional `description` | `201`. Returns the new category. Duplicate names return `409 DUPLICATE`. |
| `PATCH /api/categories/:id` | Staff. One or both fields | `200`. Returns the updated category. |
| `DELETE /api/categories/:id` | Staff. Category ID | `204`. Deletes an unused category. Any reference, including an archived property, results in `409 CATEGORY_IN_USE`. |

Names must be nonempty and at most 100 characters. Uniqueness ignores surrounding whitespace and case. Descriptions allow up to 500 characters and default to an empty string.

## Properties

Writes require a staff or admin JWT. The three `GET` endpoints default to `scope=public`, even when the caller sends a staff JWT. Public requests exclude archived properties. With `scope=staff`, a staff or admin JWT is required and archived records are visible. An archived listing or file requested directly in public scope returns `404`. Explicitly filtering for `status=archived` in public scope returns `403`.

| Method and path | Access and input | Success and effect |
| --- | --- | --- |
| `GET /api/properties` | Public or staff scope. Optional filters below | `200`. Returns `{ items, page, limit, total, totalPages }`, newest first. |
| `GET /api/properties/:id` | Public or staff scope. Property ID | `200`. Returns one property with its category and file metadata. |
| `POST /api/properties` | Staff. Full property JSON | `201`. Creates an `available` property and returns it. |
| `PATCH /api/properties/:id` | Staff. At least one editable field | `200`. Updates and returns an available property. A non-editable state returns `409`. |
| `DELETE /api/properties/:id` | Staff. Property ID | `204`. Archives an available or sold property. Repeating the archive succeeds. An active lease or procedure returns `409 PROPERTY_IN_USE`. |
| `POST /api/properties/:id/photos` | Staff. Multipart `file` with JPEG, PNG or WebP data | `201`. Adds a photo to an available property and returns the updated property. |
| `POST /api/properties/:id/documents` | Staff. Multipart `file` with a PDF | `201`. Adds a public document to an available property and returns the updated property. |
| `GET /api/properties/:id/files/:fileId` | Public or staff scope. Property and file IDs | `200`. Streams the image inline or the PDF as an attachment. |

### Search and pagination

For example, the following request finds the first five rental listings in Lozenets with an area of at least 40 m².

```sh
curl -fsS 'http://127.0.0.1:15050/api/properties?district=Lozenets&type=rent&minArea=40&limit=5'
```

| Parameter | Meaning |
| --- | --- |
| `q` | Literal, case-insensitive search across title, address, district, deed number and description. Up to 100 characters. |
| `district` | Exact, case-insensitive district name, up to 100 characters. |
| `category` | Category `_id` from the category list. |
| `minArea`, `maxArea` | Inclusive nonnegative bounds in m². Minimum cannot exceed maximum. |
| `type` | `rent` or `sale`. |
| `status` | `available`, `in_procedure`, `rented`, `sold` or `archived`. The last requires staff scope. |
| `scope` | `public` by default or `staff` with staff permissions. |
| `page`, `limit` | Page 1–100,000, default 1. Page size 1–100, default 12. Both are integers. |

### Creating and editing a listing

Use a category ID from `GET /api/categories`. The following example includes all required fields. Among these fields, `currency` and `description` are optional.

```json
{
  "title": "Small office in Lozenets",
  "address": "12 Example Street",
  "district": "Lozenets",
  "coordinates": { "lat": 42.673, "lng": 23.322 },
  "area": 56.5,
  "category": "<category-id>",
  "price": 480,
  "currency": "EUR",
  "type": "rent",
  "actNumber": "DEMO-101",
  "description": "Ground-floor office with a separate entrance."
}
```

- Text limits are 150 characters for `title`, 250 for `address`, 100 each for `district` and `actNumber`, and 3,000 for `description`.
- `area` must be at least 0.01 m² and `price` must be nonnegative. `EUR` is the only supported currency and the default. Use JSON numbers for area, price and coordinates.
- Supply both `lat` (−90 to 90) and `lng` (−180 to 180) whenever writing `coordinates`. Use `rent` or `sale` for `type`.
- A patch accepts any nonempty subset of the listed fields. The server manages status, timestamps and file lists. A nonexistent category returns `400 CATEGORY_NOT_FOUND`.

Responses include `_id`, `status`, `createdAt`, `updatedAt`, `photos` and `documents`. The category expands to a category object or `null`. Each file entry includes `_id`, `name`, `mimeType`, `size`, `uploadedAt` and a relative `url`.

### File visibility and limits

**Anyone who can view a listing can read its files.** Use only public material. Private documents belong to an [application](#favourites-and-applications).

Upload one file per request with no extra form fields. The limit is 10 MiB per file, with up to 20 photos and 20 PDFs per property. The server checks MIME type and file signature and stores each file under a generated name outside the static directory. It does not scan for malware. Oversized files return `413`, unsupported types return `415` and a full collection or conflicting change can return `409`.

## Favourites and applications

These endpoints require a bearer JWT. All except the document download are for `citizen` accounts only. Ownership comes from the JWT, never from the request body.

| Method and path | Access and input | Success and effect |
| --- | --- | --- |
| `GET /api/watchlist` | Citizen | `200`. Returns an array of property objects, most recently saved first. Archived properties are left out. |
| `POST /api/watchlist/:propertyId` | Citizen. Property ID | `204`. Saves the property. Repeating it is a no-op. |
| `DELETE /api/watchlist/:propertyId` | Citizen. Property ID | `204`. Removes the property. Also succeeds when it was not saved. |
| `POST /api/applications` | Citizen. JSON `property`, `type` and `message` | `201`. Creates a `submitted` application with its first history entry. |
| `GET /api/applications/mine` | Citizen | `200`. Returns an array of the caller's applications, newest first. |
| `POST /api/applications/:id/documents` | Citizen who owns the application. Multipart `file` with a PDF | `201`. Adds the document and returns the application. Allowed only while `submitted`. |
| `GET /api/applications/:id/documents/:documentId` | The applicant, staff or admin | `200`. Downloads the PDF. A missing application and another person's both return `404`. |

An application contains `_id`, `type`, `message`, `status`, `property`, `documents`, `history`, `createdAt` and `updatedAt`. Each history entry has `status`, `date` and `note`. The citizen sees the note but not the officer.

- `type` is `rent` or `sale` and must match the listing. A mismatch returns `400 TYPE_MISMATCH`. `message` holds 1–2,000 characters.
- A property that is not `available` returns `409 PROPERTY_UNAVAILABLE`.
- A second active application for the same property returns `409 ALREADY_APPLIED`. A partial unique index enforces this for `submitted`, `under_review` and `auction`.
- An application holds up to five PDFs of 10 MiB each. Later uploads return `409`.

## Application review and auctions

All endpoints require a staff or admin JWT.

| Method and path | Input | Success and effect |
| --- | --- | --- |
| `GET /api/applications` | Optional `status`, `type`, `property`, `page` and `limit` (1–100, default 20) | `200`. Returns `items`, `page`, `limit`, `total` and `totalPages`, newest first. |
| `GET /api/applications/:id` | Application ID | `200`. Adds the auction ID or `null`. |
| `PATCH /api/applications/:id/status` | JSON `status` and `note` | `200`. Saves the decision and emails the applicant. |
| `POST /api/auctions` | JSON `property`, `startingPriceMinor`, `deadline` and `applications` | `201`. Reserves the property and moves 2–50 applications to `auction`. |
| `GET /api/auctions` | None | `200`. Returns an array of auctions, newest first. |
| `GET /api/auctions/:id` | Auction ID | `200`. Returns the auction and its participants. |
| `PATCH /api/auctions/:id/winner` | JSON `applicationId` and optional `note` | `200`. Approves the winner and rejects the other participants. |

Staff responses add `applicant` and the `officer` name in each history entry. Write responses include `notificationSent`. A mail failure leaves the saved decision in place.

| Current status | Allowed next status |
| --- | --- |
| `submitted` | `under_review` |
| `under_review` | `approved`, `rejected` with a required `note`, or `auction` through `POST /api/auctions` |
| `auction` | `approved` or `rejected` through the auction result |

Approval and opening an auction atomically change the property from `available` to `in_procedure`. Only one procedure can hold a property.

```json
{
  "property": "<property-id>",
  "startingPriceMinor": 50000,
  "deadline": "2027-01-20T15:00:00Z",
  "applications": ["<application-id>", "<application-id>"]
}
```

An auction is `open` until its deadline, then `awaiting_result`, and `closed` once it has a winner. Bidding happens outside the portal. The first winner is final. Repeating the same winner completes an interrupted request.

| Code | Meaning |
| --- | --- |
| `403 OWN_APPLICATION` | The officer is an applicant in this procedure. |
| `409 INVALID_TRANSITION` | The current status does not allow this action. |
| `409 APPLICATION_CONFLICT` | The application changed during the request. |
| `409 PROPERTY_UNAVAILABLE` | Another procedure holds the property. |
| `409 INVALID_PARTICIPANTS` | A participant is not under review for this property. |
| `409 AUCTION_OPEN` | The deadline has not passed. |
| `409 AUCTION_CLOSED` | A different winner was already recorded. |
| `400 NOT_A_PARTICIPANT` | The winner is not in this auction. |

## Contracts and payments

Staff includes administrators. Money fields ending in `Minor` contain integer euro cents. Calendar dates use `YYYY-MM-DD` and the portal uses Sofia time for today's date.

| Method and path | Access | Result |
| --- | --- | --- |
| `GET /api/contracts/eligible` | Staff | Approved applications with verified applicants and matching reserved EUR properties. |
| `POST /api/contracts/preview` | Staff | Calculates installments from the proposed terms without saving. |
| `POST /api/contracts` | Staff | Checks eligibility and returns the signed contract with `201` and `notificationSent`. |
| `GET /api/contracts` | Staff | Contract summaries, newest first. |
| `GET /api/contracts/mine` | Citizen | Contract summaries for the authenticated citizen. |
| `GET /api/contracts/:id` | Owner or staff | Summary plus payments and receipt history. A missing or foreign contract returns `404`. |
| `PATCH /api/contracts/:id/payments/:paymentId` | Staff | Records money already received against one installment and returns the updated contract. |

The review screens link to `/staff/contracts/new?applicationId=<id>` after approval. Treat approval as final. The server reads ownership from the application and requires the same type on the property. The contract, installments and property status are saved in one versioned property update. Catalog responses exclude contracts. A second signing attempt returns `409`. The mail service runs after saving, and a delivery failure sets `notificationSent` to false.

Use the same JSON for preview and creation. A rental with three €100 installments looks like this.

```json
{
  "applicationId": "a00000000000000000000001",
  "type": "rent",
  "startDate": "2027-01-01",
  "endDate": "2027-03-31",
  "firstDueDate": "2027-01-05",
  "amountMinor": 10000
}
```

The first payment falls in the first rental month. The schedule repeats the original due day through the inclusive end date, using the last day of shorter months, up to 600 installments. Each due date carries the full agreed rent. A sale uses one installment due on the sale date.

```json
{ "applicationId": "a00000000000000000000002", "type": "sale", "startDate": "2027-01-01", "amountMinor": 1450000 }
```

Use the contract's `_id` and the selected entry's `payments[]._id` in the PATCH path. Send the last observed `paidMinor` as `expectedPaidMinor`. For example, the first €40 payment against a €100 installment uses this body.

```json
{ "amountMinor": 4000, "paidOn": "2027-01-05", "expectedPaidMinor": 0 }
```

The remaining €60 payment would use `expectedPaidMinor: 4000`. Reload after a `409` conflict to check the latest balance. Future receipt dates and overpayments return `400`. Each receipt includes its amount and date. The contract summary shows `outstandingMinor` and the earliest unpaid `nextDueDate`, or null once fully paid.

## Statistics

| Method | Path | Access | Response |
|---|---|---|---|
| GET | `/api/stats` | Admin | Property counts by status and listing type, active monthly rent and monthly application totals |

`monthlyRentMinor` sums the agreed monthly rent in cents for leases covering today's date in Sofia, regardless of payment status.

Open `/admin/statistics` as an administrator. The API counts each application once by creation date, regardless of its current status. It returns the previous five calendar months and the current month to date in `Europe/Sofia` time, in chronological order. Months without submissions have a count of zero.

The response includes archived properties in `total` and `byStatus.archived`. The `available` count includes only properties with the `available` status. Listing types use `rent` and `sale`, matching the property model.

```json
{
  "properties": {
    "total": 30,
    "available": 29,
    "byStatus": {
      "available": 29,
      "in_procedure": 0,
      "rented": 0,
      "sold": 0,
      "archived": 1
    },
    "byType": { "rent": 20, "sale": 10 }
  },
  "monthlyRentMinor": 0,
  "applicationsByMonth": [
    { "month": "2026-08", "count": 4 },
    { "month": "2026-09", "count": 0 },
    { "month": "2026-10", "count": 2 },
    { "month": "2026-11", "count": 6 },
    { "month": "2026-12", "count": 3 },
    { "month": "2027-01", "count": 1 }
  ]
}
```

## Health checks

| Method and path | Access | Result |
| --- | --- | --- |
| `GET /healthz` | Public | `200` with `{"ok":true}` when Express responds. Used for startup and liveness. |
| `GET /readyz` | Public | `200` with `{"ok":true}` after a MongoDB ping, or `503` with `{"ok":false}` when disconnected or the ping fails. |

## Errors

The API returns errors in the following JSON shape. The readiness probe has its own response above. Use the `X-Request-Id` response header to correlate a request with server events.

```json
{"error":{"code":"FORBIDDEN","message":"Access denied."}}
```

| Status | Meaning |
| --- | --- |
| `400` | Invalid input, identifier, query, JSON or multipart fields. |
| `401` | Missing or invalid session, credentials or verification details. |
| `403` | Insufficient permissions, rejected origin or missing write header. |
| `404` | Missing route or resource, including a listing hidden by the current scope. |
| `409` | Duplicate, referenced category, incompatible state or concurrent update. |
| `413` | Request body or file exceeds the size limit. |
| `415` | Unsupported file type or encoding. |
| `429` | Rate limit reached. Wait for `Retry-After` before retrying. |
| `500` | Unexpected server error. Use the request ID for diagnosis. |
| `503` | Email delivery or database readiness failed. |

## Rate limits

Each Express process keeps its own counters. The API-wide limit applies in addition to the narrower limits.

| Requests | Limit |
| --- | --- |
| All `/api` paths | 180 per minute per IP |
| `/healthz` and `/readyz` | 30 per minute per IP for each probe independently |
| Login | 25 per IP and 5 failed attempts per normalized email every 15 minutes |
| Registration | 10 per IP and 3 per normalized email every 15 minutes |
| Verification | 12 per IP and 5 per token every 15 minutes |
| Refresh | 30 per minute per IP |
| Applications | 20 per citizen every 15 minutes |
| Application documents | 30 uploads per citizen every 15 minutes |
| Role changes | 5 failed attempts per acting administrator every 15 minutes |

Counters reset on restart. Users sharing an address can affect one another. Keep `TRUST_PROXY_HOPS=0` for direct connections. A value of `1` assumes one trusted, isolated proxy that controls `X-Forwarded-For`. Multiple replicas need shared counters and a limit at the network edge.

## Adding a module

Mount routers in [app.js](../server/src/app.js) before the API fallback. Use `allow(sessions.authenticate)` for signed-in users and `allow(sessions.authenticate, 'staff', 'admin')` for staff. Derive ownership from `req.user.id`. Include the ownership condition in database queries, including file reads, and explicitly select the fields returned to clients.

Use `request` from the [shared client](../client/src/api/client.js). Its paths start after `/api`, for example `request('/users/' + id)`.

Application review and auctions use the [shared mail service](../server/src/services/mail.js) after saving a decision.

```js
await req.app.locals.sendMail({
  to: applicant.email,
  subject: 'Application status',
  text: 'Your application is now ' + status + '.'
});
```

The service accepts one recipient, a single-line subject and plain text. File and URL access are disabled. Keep a saved decision valid if delivery fails. Reliable retries would require a durable queue or outbox.

## Security boundaries

- Passwords use bcrypt with cost 12. Unknown addresses also incur a dummy bcrypt comparison. Generic responses reduce account disclosure, although timing can vary.
- The portal has no language model or command execution path for uploaded content. React renders user strings as text. Request schemas constrain accepted fields and search terms are escaped. A future AI module must isolate untrusted content, keep secrets out of prompts and authorize each operation independently.
- The map accepts inline styles and loads tiles from OpenStreetMap. The provider receives tile requests and the client network address. A real municipal deployment would need a privacy review, protected audit logs, backups, database transport encryption and stronger account controls.

The project uses bcrypt as required by the assignment and makes no claim of full NIST compliance. The session design uses rotation in a first-party login system. The portal does not implement an OAuth authorization server.

Further reading includes [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html), [RFC 9700 section 4.14](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14) and [OWASP Prompt Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).
