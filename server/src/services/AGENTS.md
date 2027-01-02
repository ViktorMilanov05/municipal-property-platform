# Application services

Use strict input schemas in `validation.js` and `catalogValidation.js`. Map failures to the existing HTTP error codes. Preserve the character minimum, UTF-8 byte limit and strength checks in `password.js`.

`sessions.js` signs short-lived JWTs and rotates the refresh credential with an atomic conditional update. Only its digest is stored. Verify authenticity before invalidating a session on replay. Keep the absolute expiration time and user version check.

`mail.js` accepts a validated recipient, subject and plain text. File and URL access stay disabled. `fileStorage.js` checks MIME and signatures, generates storage keys and resolves them under the upload root. User filenames are display metadata.
