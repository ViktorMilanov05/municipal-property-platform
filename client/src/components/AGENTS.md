# Shared components

The City links use district names from the seeded catalog. Keep their query strings compatible with `districtFromSearch` in `catalogLabels.js`. `city.css` owns the lighting toggle, pins and motion. Retain accessible labels and reduced-motion behavior.

`usePropertyList.js` separates draft filters from applied queries, resets pagination on submission and cancels superseded requests. The public catalog and staff list share this hook. `PropertyMap.jsx` supports both a results map and coordinate selection. Match marker numbers to the source list even when some properties lack coordinates.
