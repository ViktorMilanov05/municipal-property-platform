# HTTP routes

See `../app.js` for router prefixes. Public registration in `auth.js` creates a citizen. Keep the same registration response for an existing verified address. Ownership of sessions comes from authentication. Revoke operations must stay scoped to the requester.

`GET /api/users/:id` allows the account owner or an admin to read a verified profile. Refuse other users before a database lookup. Listing users and changing roles require admin access. A role change rechecks the administrator password, rejects self-change and updates the target role and authVersion atomically. Preserve conflict handling.

`watchlist.js` and `applications.js` scope every citizen query to the requester. Application documents are private to the applicant and staff. Keep `/mine` above `/:id` routes.

`categories.js` and `properties.js` expose public reads. Writes and staff scope require staff or admin privileges. Use verified IDs and explicit fields. Apply property visibility rules before file downloads.
