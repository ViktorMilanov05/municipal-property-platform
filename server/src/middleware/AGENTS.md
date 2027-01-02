# Request security and errors

Follow the order in `../app.js`. Keep probe rate limits separate from the API limit. Validate browser origins and require the municipal request header for writes. Route guards authenticate first, then check allowed roles. Keep authentication, authorization and rate-limit failures distinguishable.

`catalogErrors.js` maps expected errors into public JSON. Return a generic message for unexpected exceptions. Correlate logs by request ID and omit raw headers, tokens and request bodies.
