# Event Management Portal API

NestJS 12, Sequelize 6, MySQL 8 and TypeScript. Run the commands below from `backend`. The React/Vite project lives in the sibling `frontend` directory.

## Local setup

Use the Node version in `.node-version`. Create a dedicated database and account in MySQL. Replace the example password before running the SQL.

```sql
CREATE DATABASE event_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'event_portal'@'localhost' IDENTIFIED BY 'replace-with-a-unique-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX, ALTER, REFERENCES
  ON event_portal.* TO 'event_portal'@'localhost';
```

```powershell
npm.cmd ci
Copy-Item .env.example .env
```

Enter your MySQL connection details in `.env`. For local MySQL 8 password authentication, set `DB_PUBLIC_KEY_PATH` to a trusted copy of the server's **public** key if the driver reports `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`. On Windows the file is often `C:/ProgramData/MySQL/MySQL Server 8.0/Data/public_key.pem`. For a remote MySQL connection, use `DB_CA_PATH` with a trusted CA certificate and a matching database hostname for TLS.

The example enables `DB_SYNC=true` to create missing tables on startup. It does not drop tables or migrate existing columns. Set it to `false` once the schema is provisioned. Plan schema changes separately.

Build and create an admin with a password of 10 to 128 characters. This PowerShell prompt keeps the password out of command history.

```powershell
npm.cmd run build
$env:NEW_USER_PASSWORD = (Get-Credential -UserName admin -Message 'Enter the new portal password').GetNetworkCredential().Password
try {
  npm.cmd run user:create -- admin admin
} finally {
  Remove-Item Env:NEW_USER_PASSWORD
}
npm.cmd run start:dev
```

Regular users can sign up via `POST /api/auth/signup`. Only the CLI can create admins. Usernames allow 3 to 40 letters, digits, dots, underscores and hyphens. Passwords must contain 10 to 128 characters including at least one non-whitespace character. Password hashes use Argon2.

## HTTP API

The default base URL is `http://localhost:3000/api`. The API accepts JSON except when uploading photos. Send the login cookie on protected requests.

| Method and path | Who | Purpose |
| --- | --- | --- |
| `POST /auth/signup` | Anyone | Send `{"username":"alice","password":"your-password"}`. Returns HTTP 201 with `id`, `username` and `role`. Sign in separately. |
| `POST /auth/login` | Anyone | Send `{"username":"alice","password":"…"}`. Sets a 12-hour HttpOnly cookie. |
| `GET /auth/me` | Signed in | Get the current account ID, username and role. |
| `GET /auth/session` | Signed in | Subscribe to heartbeat and logout events. |
| `POST /auth/logout` | Signed in | Invalidate this session and clear its cookie. |
| `GET /categories` | Signed in | Read the category tree with nested `children`. |
| `POST /categories` | Admin | Send `{"name":"Music"}` for a root or `{"name":"Jazz","parentId":1}` for a child. Sibling names must be unique. |
| `POST /events` | Signed in | Create an event using multipart form data. |
| `GET /events` | Anyone | List published events. |
| `GET /events/categories` | Anyone | List categories used by published events. |
| `GET /events/mine` | Signed in | List your own published and waiting events. |
| `GET /events/mine/:id/photos/:photoId` | Owner | Preview photos of your own events, including scheduled ones. |
| `GET /events/:id/photos/:photoId` | Anyone | Retrieve a published event photo. |
| `GET /admin/events` | Admin | Includes creator, photo metadata and publication status. |
| `GET /admin/events/:id/photos/:photoId` | Admin | Preview any photo, including waiting and temporarily deleted events. |
| `DELETE /events/:id?mode=temporary&confirm=true` | Owner or admin | Hide an event and all its photos. |
| `POST /admin/events/:id/restore` | Admin | Restore the original publication schedule. |
| `DELETE /events/:id?mode=permanent&confirm=true` | Admin | Permanently delete the event and photos. |

Signup rejects invalid fields (including `role`) with HTTP 400 and duplicate usernames with HTTP 409. Signup and login each allow five requests per IP per minute per API process.

For either delete mode, the client should show a confirmation dialog before sending `confirm=true`. Successful deletion and restoration return HTTP 204.

### Create and browse events

Send these multipart fields, repeating `photos` once per file.

| Field | Example | Validation |
| --- | --- | --- |
| `title` | Acoustic evening | 1–150 characters after trimming |
| `description` | Live music in the garden | 1–5,000 characters after trimming |
| `categoryId` | 1 | Existing category ID |
| `publishAt` | `2027-05-01T18:00:00+05:30` | ISO timestamp with `Z` or an explicit offset |
| `photos` | one.jpg, two.png | 1–5 still JPEG, PNG or WebP images, up to 5 MiB and 20 megapixels each |

The API checks and decodes images, scales them to fit within 1920 × 1920, and saves WebP copies in MySQL. The event and photos are committed together. Lists return photo URLs and omit binary data.

Publication uses one UTC instant. The example above becomes visible at `2027-05-01T12:30:00.000Z` everywhere. All event lists accept `timeZone` (IANA name, defaults to UTC), `page` (default 1) and `limit` (default 20, maximum 100). Responses contain `items`, `page`, `limit`, `total` and `timeZone`. Each item includes UTC `publishAt` and offset-aware `publishAtLocal`. The admin list accepts `status=all|published|waiting|deleted`. The default `all` excludes temporarily deleted events.

```text
GET /api/events?timeZone=Asia%2FKolkata&page=1&limit=20
GET /api/admin/events?status=waiting&timeZone=America%2FNew_York
```

All event lists also accept an optional title substring `search`, an exact `categoryId` and `sort=newest|oldest`. The API filters before paginating and orders by publication time.

### Browser sessions

Use the same site for the API and UI. In development use `localhost` for both. Set `FRONTEND_ORIGIN` to the exact UI origin and include credentials in fetch requests. Set `NODE_ENV=production` and use HTTPS for secure cookies in production.

```js
const api = 'http://localhost:3000/api';
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const query = new URLSearchParams({ timeZone });
const response = await fetch(api + '/events?' + query, { credentials: 'include' });

// Open this stream after login. Close it on logout or component unmount.
const stream = new EventSource(api + '/auth/session', { withCredentials: true });
stream.addEventListener('logout', (event) => {
  stream.close();
  const { message } = JSON.parse(event.data);
  // Clear the current user in React and display this message at sign-in.
  console.info(message);
});
```

Each login replaces the user's session hash in MySQL. The previous browser receives a `logout` event with code `SESSION_REPLACED`. If the stream disconnects, recheck `/auth/me` and handle HTTP 401 on protected routes. Login allows five requests per IP per minute per API process. Live notifications are immediate within one process. A 25-second database recheck handles missed notifications and sessions replaced on another instance.

## Tests

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

For HTTP integration tests, create a separate empty MySQL database named `event_portal_test` and grant the test account access. Use the same connection settings as above. Tests require a database name ending in `_test`.

```powershell
$env:DB_NAME = 'event_portal_test'
$env:DB_SYNC = 'true'
try {
  npm.cmd run test:e2e
} finally {
  Remove-Item Env:DB_NAME, Env:DB_SYNC
}
```
