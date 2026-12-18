# Shot PhotoGraphy - portal (admin, client links, upload sessions)

This repo is the single source for **both** addresses:

- `https://shotph.github.io/` - the gallery, served by GitHub Pages from this repo.
- `https://shotphx.pages.dev/` - the same gallery, plus the client portal, served by the
  Cloudflare Pages project `shotphx`. Every push to `main` runs
  `.github/workflows/deploy-pages.yml`, which deploys this repo to that project.

Never deploy to the Pages project by hand without this repo's files, or the worker is lost.

## What is in here

| Path | What it is |
| --- | --- |
| `index.html`, `portraits.html`, ... `videos.html`, `img/` | the gallery (unchanged, owned by the gallery work) |
| `_worker.js` | Cloudflare Pages advanced-mode worker: serves `/admin`, `/portal`, `/s/<token>`, the `/api/new/*` endpoints, and proxies every other `/api/*` request to the old backend |
| `_routes.json` | sends every request through the worker |
| `admin.page`, `admin.js` | admin: step 1 creates the job + password, step 2 uploads a session |
| `session.page`, `session.js` | the client session link (`/s/<token>`), password gate, photo viewer |
| `portal.page`, `portal.js`, `photo-viewer.js`, `zip.js` | the client portal (`/portal`), unchanged behaviour from the old build |
| `portal.css` | styles added by the portal (job cards, counters, session page) |
| `lib/` | libarchive.js (wasm) used to unpack zip/rar/7z/tar.gz in the browser before upload |

## The backend is NOT in this repo

Client accounts, login, photo upload, photo serving, the zip download and the booking API are
still served by the **previous deployment** of the same Pages project:

    https://5f4070f4.shotphx.pages.dev   (project `shotphx`, deployment id 5f4070f4-7069-4d65-811a-f3c9ce3efc7e)

`_worker.js` reaches it through the `PORTAL_ORIGIN` setting (default in code: that URL). Its
source was never saved anywhere, so it cannot be rebuilt from this repo. Consequences:

- **Do not delete that deployment** and do not remove `PORTAL_ORIGIN`. If it disappears, login,
  uploads, photo serving, the zip download and the booking API all stop.
- It reads and writes the same D1 database (`DB`, id `0cf67bb0-4b90-4150-8812-900b65fc40e3`) and
  the same Backblaze bucket (`shotphx-client-orders`) as the portal.
- Rewriting that backend is the next real step; until then treat it as a black box that works.

Two behaviours of that backend the portal depends on:

1. `PUT /api/owner/orders/:id/upload` only accepts photos while the order is `draft`. The worker
   reopens a delivered job when a new session starts and publishes it again when the session
   finishes (`POST /api/new/jobs/:id/session` and `.../sessions/:id/finish`).
2. Login is rate-limited per IP, so the worker forwards the real client IP through the proxy.

## Data added by the portal

```sql
ALTER TABLE orders ADD COLUMN kind TEXT;                -- تجاري | مناسبات | ميديا | أفراح | يوم كامل
CREATE TABLE job_sessions (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, label TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'uploading',
  photo_count INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0);
CREATE TABLE session_assets (session_id TEXT NOT NULL, asset_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (session_id, asset_id));
```

A job (`orders`) holds photos (`order_assets`, owned by the old backend) and upload sessions
(`job_sessions`). Each session has its own unguessable `token`; `/s/<token>` asks for the job
password and then shows only that session's photos. Counters on the admin page are
`count(order_assets)` and `count(job_sessions)` per job.

## Changing things

- Job types: `KINDS` in `_worker.js` and the `<select>` in `admin.page`.
- Admin copy/labels: `admin.page`; behaviour: `admin.js`.
- Session page: `session.page`, `session.js`.
- After editing, bump the `?v=` on the CSS/JS links in the `.page` files so browsers reload them,
  then push to `main`. The Action deploys; check `https://shotphx.pages.dev/admin` afterwards.
