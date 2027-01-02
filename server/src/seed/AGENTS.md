# Demo data

The seed entry point requires explicit demo opt-in outside production. It creates missing verified accounts for citizen, staff and admin, then calls `seedProperties`. Keep credentials separate from committed fixtures.

`legacySeedData.js` describes historical records used to recognize earlier seed values. Preserve this history. Keep existing MongoDB identifiers, user edits, passwords and roles on repeated runs. Coordinate district names with the public catalog links. Never point the demo seed at a real municipal database.
