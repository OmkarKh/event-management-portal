# Evently

React, TypeScript and Vite frontend for the Event Management Portal.

## Local development

Start the [NestJS backend](../backend/README.md) on port 3000. In another terminal, run these commands from `frontend`.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies `/api` to the backend, including photo downloads, login cookies and the session event stream. To change the backend address, set the `API_TARGET` environment variable before starting Vite. Keep the backend's `FRONTEND_ORIGIN` in sync with the browser origin.

## Using the portal

- **Explore** lists published events. Search by title, select a category, change the sort order or switch between grid and list views. Open an event to browse its photos.
- **Sign up** creates a regular account. Log in to create an event. Opening Create event while signed out will take you back to the form after login.
- **My events** includes your scheduled events. Select an event to move it to Deleted. Only admins can restore it.
- **Manage events** is the admin view. Filter by publication status, open event details to inspect the creator and photos, and confirm a temporary or permanent deletion. Restore events from the Deleted tab.
- **Categories** lets admins add top-level and nested categories. An admin needs to add at least one category before anyone can create an event. Use the backend CLI to provision the first admin.

Times default to your device zone. Use the globe in the header to change the display and scheduling zone. All dates refer to publication. Event lists refresh once a minute and on window focus when stale. Logging in elsewhere ends the previous session.

## Checks and deployment

```powershell
npm.cmd run lint
npm.cmd run build
```

Serve `dist` over HTTPS. Route `/api` to NestJS on the same origin and disable response buffering for `/api/auth/session`. Set `FRONTEND_ORIGIN` to the production origin and `NODE_ENV=production` on the backend.
