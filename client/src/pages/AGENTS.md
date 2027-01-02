# Portal screens

Register routes in `../main.jsx`. `Access.jsx` handles sign-in, registration and email confirmation. Read a verification token from the URL fragment. Keep it out of query strings and logs.

`Users.jsx` manages roles and asks for the administrator's password. `Sessions.jsx` deals with current and other sessions. Preserve confirmation before sensitive actions.

`Home.jsx` and `PropertyDetails.jsx` are public. `Favourites.jsx` and `MyApplications.jsx` are for citizens.

`DemoPublicCatalog.jsx` is the live public listing page. Keep its map, results and details dialog synchronized. `PropertyList.jsx`, `PropertyForm.jsx` and `CategoryManagement.jsx` are staff screens. Preserve error and loading states and keyboard access.
