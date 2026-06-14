# MotionEase Desktop Plugin — Claude Code Handoff

## What this is

Stage 1 of a desktop integration for motionease.app: a native Premiere Pro 2026 UXP panel
that lets video editors trigger Remotion renders locally (bypassing AWS cloud rendering costs)
and auto-import the ProRes output directly into their timeline.

This repo contains complete boilerplate for all five layers. Your job is to close the gaps
listed in **Action Items** below and get a testable Windows installer out the door.

## Repo layout

```
motionease-uxp/
├── ARCHITECTURE.md          ← Read this first. Full data-flow, auth sequence, security model.
├── CLAUDE.md                ← You are here.
│
├── plugin/                  ← UXP panel (React, bundles to dist/bundle.js)
│   ├── manifest.json        ← Plugin ID: com.motionease.premiere-plugin
│   ├── index.html
│   ├── webpack.config.js
│   ├── package.json
│   ├── scripts/
│   │   └── package-ccx.js  ← Zips plugin/ → dist/motionease-plugin.ccx
│   └── src/
│       ├── index.jsx
│       ├── App.jsx          ← Polls /health + /auth-status every 2.5s
│       ├── config.js        ← LOCAL_SERVER_URL = http://127.0.0.1:3847
│       └── components/
│           ├── AuthPanel.jsx    ← Opens browser → shell.openExternal()
│           ├── RenderPanel.jsx  ← Render form, SSE progress, ppro import
│           └── StatusBar.jsx
│
├── local-server/            ← Node.js render server (runs as Windows Service)
│   ├── server.js            ← Express, REST + SSE, AES-256 token storage
│   ├── install-service.js   ← Registers as Windows Service via node-windows
│   ├── uninstall-service.js
│   └── package.json         ← build-exe script uses pkg
│
├── installer/
│   └── motionease-setup.iss ← Inno Setup 6 script, uses UPIA for plugin install
│
└── nextjs/                  ← Drop these into the existing motionease.app Next.js repo
    ├── app/
    │   ├── desktop-auth/
    │   │   ├── page.tsx         ← Server component, handles Clerk redirect
    │   │   └── DesktopAuthClient.tsx ← Posts JWT to local server
    │   └── api/desktop/
    │       ├── validate/route.ts ← Verifies Clerk JWT, returns user + credits
    │       ├── deduct/route.ts   ← Atomic Redis credit deduction (Lua script)
    │       └── download/route.ts ← Serves installer download URL (requires auth)
    └── components/
        └── DownloadDesktopButton.tsx ← Drop into account settings page
```

---

## Services you have access to

| Service | Used for |
|---------|----------|
| **Clerk** | JWT template creation, session token verification |
| **Vercel** | Deploy the new Next.js routes |
| **AWS S3** | Host the installer `.exe` + Remotion bundle |
| **Upstash Redis** | Credit balance storage (already in use on motionease.app) |

---

## Action Items (ordered by dependency)

### 1. Create the Clerk JWT Template

The auth flow depends on a custom JWT template called `motionease-desktop`.
The local server verifies tokens issued by this template.

**Do this via the Clerk Dashboard API or MCP:**

Template name: `motionease-desktop`

Claims to add:
```json
{
  "email": "{{user.primary_email_address}}",
  "userId": "{{user.id}}"
}
```

Settings:
- **Token lifetime:** `86400` seconds (24 hours — this is intentional; the local server
  uses it as a long-lived session key, not a short-lived access token)
- **Allowed clock skew:** `5` seconds

After creating it, add the signing key to Vercel env vars:
```
CLERK_JWT_KEY=<paste the JWKS public key from the template>
```

This key is used in `nextjs/app/api/desktop/validate/route.ts` and
`nextjs/app/api/desktop/deduct/route.ts` to verify tokens offline (no Clerk API
call needed per request).

---

### 2. Integrate the Next.js files into the live repo

Copy the `nextjs/` folder contents into the motionease.app repo:

```bash
# From the motionease.app repo root:
cp -r motionease-uxp/nextjs/app/desktop-auth  app/desktop-auth
cp -r motionease-uxp/nextjs/app/api/desktop   app/api/desktop
cp    motionease-uxp/nextjs/components/DownloadDesktopButton.tsx  components/
```

Then add `DownloadDesktopButton` to the account settings page:
```tsx
// In app/(dashboard)/settings/page.tsx or wherever account settings live
import DownloadDesktopButton from '@/components/DownloadDesktopButton';

// Inside the JSX, somewhere in the integrations/tools section:
<DownloadDesktopButton />
```

Add the required env vars to Vercel (production + preview):
```
CLERK_JWT_KEY=...              # From step 1
UPSTASH_REDIS_REST_URL=...     # Already set if Redis is in use — confirm it's present
UPSTASH_REDIS_REST_TOKEN=...   # Same
```

Deploy to Vercel and verify these routes return expected responses:
- `GET /api/desktop/download?platform=windows` — should redirect (302) to installer URL
- `POST /api/desktop/validate` with a valid Bearer token — should return `{ user, creditsRemaining }`
- `GET /desktop-auth?port=3847` while signed in — should render the auth bridge page

---

### 3. Fix the missing CLI flags in server.js

The Inno Setup installer calls:
```
motionease-server.exe --install-service
motionease-server.exe --uninstall-service
```

But `server.js` doesn't parse these flags yet. Add this block **before** the
`app.listen(...)` call at the bottom of `local-server/server.js`:

```js
// CLI mode: install or uninstall the Windows service
const arg = process.argv[2];
if (arg === '--install-service') {
  require('./install-service');   // exits after registering
  process.exit(0);
}
if (arg === '--uninstall-service') {
  require('./uninstall-service'); // exits after removing
  process.exit(0);
}
```

Also add a `.env` file to `local-server/` for local dev:
```
MOTIONEASE_API_URL=https://motionease.app
# ENCRYPTION_KEY is intentionally omitted — derived from machine identity at runtime
```

---

### 4. Decide and implement the Remotion bundle strategy

`RenderPanel.jsx` sends a `bundleUrl` field to `POST /render`. The local server
passes this to `npx remotion render <bundleUrl> <compositionId> <outputPath>`.

**Two options:**

**Option A — Remote bundle (recommended for Stage 1):**
Host a pre-built Remotion bundle on S3. The panel sends the S3 URL. Remotion CLI
downloads and caches it on first render. Subsequent renders use the cache.

```bash
# In your Remotion project:
npx remotion bundle src/index.tsx --out-dir ./bundle
aws s3 sync ./bundle s3://motionease-assets/remotion-bundle/v1/ --acl public-read
```

Then in `local-server/server.js`, the `bundleUrl` will be something like:
`https://motionease-assets.s3.amazonaws.com/remotion-bundle/v1/index.html`

Update `RenderPanel.jsx` to fetch the current bundle URL from your API instead of
having it hardcoded:
```js
// In RenderPanel.jsx useEffect on mount:
const res = await fetch(`${MOTIONEASE_API_URL}/api/desktop/bundle-url`);
const { url } = await res.json();
setBundleUrl(url);
```

Add the corresponding route to Next.js:
```ts
// app/api/desktop/bundle-url/route.ts
export async function GET() {
  return Response.json({ url: process.env.REMOTION_BUNDLE_URL });
}
```

Add to Vercel env: `REMOTION_BUNDLE_URL=https://...`

**Option B — Bundle ships in the installer:**
Bundle the Remotion output into the installer `.exe`. Larger download (~50–200 MB
depending on assets), but works fully offline. Set `REMOTION_BUNDLE_PATH` env var
in the Windows Service to the extracted path.

Option A is strongly preferred for Stage 1 — faster installs, bundle updates don't
require a new installer release.

---

### 5. Replace the hardcoded compositions list in RenderPanel.jsx

Currently `COMPOSITIONS` is a hardcoded array in `RenderPanel.jsx`. Replace it
with a fetch from your API so users see their actual MotionEase templates:

```js
// Add to RenderPanel.jsx, inside useEffect on mount:
const res = await fetch(`${MOTIONEASE_API_URL}/api/desktop/compositions`, {
  headers: { Authorization: `Bearer ${storedToken}` }
});
const { compositions } = await res.json();
setCompositions(compositions);
```

Add the route:
```ts
// app/api/desktop/compositions/route.ts
// Verify token (same pattern as validate/route.ts), then query your DB/Redis
// for the user's available Remotion compositions.
// Returns: { compositions: [{ id: string, label: string }] }
```

---

### 6. Upload the installer to S3 and wire up the download route

The download route (`nextjs/app/api/desktop/download/route.ts`) currently
redirects to a GitHub Releases URL placeholder. Update it to use S3:

```ts
// Replace the INSTALLER_URLS object with:
const INSTALLER_URLS = {
  windows: process.env.INSTALLER_WINDOWS_URL,  // S3 presigned or public URL
};
```

Upload steps:
```bash
# After building the installer with Inno Setup on a Windows machine:
aws s3 cp dist/MotionEase-Premiere-Setup-v1.0.0.exe \
  s3://motionease-assets/installers/windows/MotionEase-Premiere-Setup-v1.0.0.exe \
  --acl public-read

# Or use a presigned URL for auth-gated downloads:
aws s3 presign s3://motionease-assets/installers/windows/MotionEase-Premiere-Setup-v1.0.0.exe \
  --expires-in 3600
```

Add to Vercel env: `INSTALLER_WINDOWS_URL=https://...`

---

### 7. Initialize credit balances in Redis

The deduct route reads from `credits:{userId}`. New users will get `null` (treated
as 0) unless you seed initial credits on signup.

Add a Clerk webhook handler if one doesn't exist:
```ts
// app/api/webhooks/clerk/route.ts
// On user.created event → redis.set(`credits:${userId}`, INITIAL_CREDITS)
```

Where `INITIAL_CREDITS` is whatever your free tier allocation is (e.g. `5`).

Check whether motionease.app already has a Clerk webhook handler. If so,
add the credit seeding there rather than creating a new route.

---

### 8. Build and test the full flow locally

You can't run Premiere Pro in the Claude Code environment, but you can validate
most of the stack:

```bash
# 1. Start the local server
cd local-server && npm install && node server.js

# 2. In another terminal — simulate the auth callback (replace TOKEN with a real Clerk JWT):
curl -X POST http://127.0.0.1:3847/auth-callback \
  -H "Content-Type: application/json" \
  -d '{"token":"<clerk-jwt>"}'

# 3. Check auth status
curl http://127.0.0.1:3847/auth-status

# 4. Trigger a test render (use a known-good Remotion bundle URL)
curl -X POST http://127.0.0.1:3847/render \
  -H "Content-Type: application/json" \
  -d '{
    "compositionId": "HelloWorld",
    "bundleUrl": "https://motionease-assets.s3.amazonaws.com/remotion-bundle/v1/index.html",
    "inputProps": {},
    "filename": "test-render.mov"
  }'

# 5. Stream progress (replace JOB_ID with the returned jobId):
curl -N http://127.0.0.1:3847/render/JOB_ID/progress
```

The render will fail with "npx not found" if Node/npx isn't in the PATH of the
process running the server. On Windows, make sure `node` and `npx` are in
the system PATH (not just the user PATH), since the Windows Service runs as
SYSTEM by default.

---

## Known gotchas

**`npx remotion render` on Windows requires shell: true**
The `spawn` call in `server.js` already has `shell: true` for this reason.
Do not remove it.

**`node-windows` requires admin privileges**
`install-service.js` must be run as Administrator. The Inno Setup script handles
this (`PrivilegesRequired=admin`).

**UPIA path uses `Program Files (x86)`, not `Program Files`**
Even on 64-bit Windows, Common Files lives under the 32-bit path. The installer
script already has the correct path. Don't "fix" it.

**UXP `fetch` to localhost works, but only `http://` — not `http://localhost`**
UXP resolves `localhost` differently than `127.0.0.1` on some Premiere builds.
`config.js` already uses `http://127.0.0.1:3847` — don't change this to `localhost`.

**Clerk `verifyToken` requires the public JWKS key, not the secret key**
`validate/route.ts` uses `jwtKey` (the public key from the JWT template), not
`CLERK_SECRET_KEY`. These are different values. Get the public key from:
Clerk Dashboard → JWT Templates → motionease-desktop → Public Key (JWKS format).

**The `ppro` API `insertClip` call in RenderPanel.jsx may need adjustment**
The Premiere Pro UXP API for inserting clips varies slightly between v25.0 and v25.x.
Test against the target Premiere version and refer to:
https://developer.adobe.com/premiere-pro/uxp/ppro_reference/

---

## What's explicitly out of scope for Stage 1

- macOS support (UPIA path differs, service mechanism differs — design for Stage 2)
- Adobe Exchange marketplace listing (requires separate Adobe review process)
- Auto-update mechanism for the installer (use Vercel to version the download URL for now)
- Offline renders (bundle must be reachable; full offline is Stage 2)
