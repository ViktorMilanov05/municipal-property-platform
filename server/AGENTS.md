# Express monolith

The production entry point is `src/server.js`. It validates configuration, connects to MongoDB, initializes model indexes and starts Express. `src/app.js` wires middleware, routers, API errors and the SPA fallback. Mount routes before the API 404 handler.

| Layer | Responsibility |
|---|---|
| [Routes](src/routes/AGENTS.md) | HTTP contracts, access checks and public response shapes |
| [Middleware](src/middleware/AGENTS.md) | Origin, limits, authorization and safe error mapping |
| [Services](src/services/AGENTS.md) | Validation, credentials, session rotation, SMTP and file storage |
| [Models](src/models/AGENTS.md) | Persistence, indexes and data exposure |
| [Seed](src/seed/AGENTS.md) | Repeatable sample accounts and catalog initialization |

For a new module, validate at its HTTP boundary, derive ownership from the authenticated user and restrict MongoDB queries accordingly. Use the shared mail service after a successful state change. Keep API behavior aligned with [docs/api.md](../docs/api.md). Configuration and passwords come from the runtime environment.
