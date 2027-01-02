# Browser API and sessions

Use `client.js` for JSON, blob and multipart requests. It prefixes /api, includes the municipal request header, sends same-origin cookies and stores access tokens in memory. Keep the refresh cookie inaccessible to JavaScript.

Preserve the shared refresh promise and cross-tab lock. Only retry SESSION_INVALID once, and only if the session ID is unchanged. Never replay a write under a new login. Pass abort signals through list requests.

Use `catalogApi.js` for property and category operations. Only staff requests opt into the staff scope. Let the browser set the multipart boundary and release temporary object URLs after downloads.
