# React client

Start at `src/main.jsx`. The app restores a session before rendering routes. Guests can browse the public catalog. After login, citizens land in the catalog, staff in property management, and admins in user management. Protected API routes enforce access independently of the visible menu.

- [Pages](src/pages/AGENTS.md) own screens and route-level state.
- [Components](src/components/AGENTS.md) own the shared filters, map, dialogs and city scene.
- [API](src/api/AGENTS.md) owns refresh, request retries and file downloads.
- Use `src/portal.css` for the shared shell and access forms, `src/catalog.css` for catalog and staff layouts. Preserve keyboard focus, responsive layouts and reduced motion. User-facing text is in English.

Run `npm run build` from the root. For local editing, Vite binds to 127.0.0.1 on port 5173 and proxies /api to the Express dev server on port 5050. Keep requests same-origin.
