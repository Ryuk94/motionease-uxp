# MotionEase Desktop Plugin — Integration Steps

## Completed ✅

### 1. Clerk JWT Template
- **Status:** ✅ Created
- **Key:** Provided to you (save to Vercel as `CLERK_JWT_KEY`)
- **Public Key:** BEGIN PUBLIC KEY format, ready for JWT verification

### 2. Local Server CLI Flags
- **Status:** ✅ Implemented
- Added `--install-service` and `--uninstall-service` flag handling in `server.js`
- Created `.env` file with `MOTIONEASE_API_URL=https://motionease.app`

### 3. Next.js Routes (in this repo, ready to copy)
- **Status:** ✅ Implemented
- ✅ `/api/desktop/validate` — Verify JWT tokens offline
- ✅ `/api/desktop/deduct` — Atomic credit deduction (Lua script)
- ✅ `/api/desktop/download?platform=windows` — Installer download redirect
- ✅ `/api/desktop/compositions` — User's Remotion compositions
- ✅ `/api/desktop/bundle-url` — Current Remotion bundle URL
- ✅ `/desktop-auth` — Auth bridge page (browser callback)
- ✅ `DownloadDesktopButton.tsx` — Account settings component

### 4. UXP Panel Updates
- **Status:** ✅ Implemented
- Updated `RenderPanel.jsx` to fetch compositions and bundle URL dynamically
- Added proxy endpoints in `server.js` to forward requests to motionease.app API
- Fixed JWT verification to use proper `jose` library (offline verification)

---

## Next Steps (User Action Required)

### A. Copy Next.js Files to motionease.app Repo

```bash
# From the motionease.app repo root:
cp -r motionease-uxp/nextjs/app/desktop-auth           app/
cp -r motionease-uxp/nextjs/app/api/desktop            app/
cp    motionease-uxp/nextjs/components/DownloadDesktopButton.tsx  components/
```

Then add `DownloadDesktopButton` to the account settings page:
```tsx
import DownloadDesktopButton from '@/components/DownloadDesktopButton';

// In the JSX:
<DownloadDesktopButton />
```

### B. Add Environment Variables to Vercel

In Vercel dashboard, add to both **Production** and **Preview** environments:

```
CLERK_JWT_KEY=<paste the full public key you received>
UPSTASH_REDIS_REST_URL=<existing, confirm present>
UPSTASH_REDIS_REST_TOKEN=<existing, confirm present>
REMOTION_BUNDLE_URL=https://motionease-assets.s3.amazonaws.com/remotion-bundle/v1/index.html
INSTALLER_WINDOWS_URL=<will set in Task 7>
```

Note: `REMOTION_BUNDLE_URL` is a placeholder. Update after you build the Remotion bundle in Task 6.

### C. Set Up Clerk Webhook for Credit Initialization

Create or update `app/api/webhooks/clerk/route.ts` in motionease.app repo:

```ts
import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { Webhook } from 'svix';

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

const INITIAL_CREDITS = 5;

export async function POST(req: NextRequest) {
  const payload = await req.text();
  const headers = Object.fromEntries(req.headers);
  
  const wh = new Webhook(process.env.CLERK_WEBHOOK_SECRET!);
  let msg;
  
  try {
    msg = wh.verify(payload, headers) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (msg.type === 'user.created') {
    const userId = (msg.data as Record<string, unknown>).id as string;
    await redis.set(`credits:${userId}`, INITIAL_CREDITS);
    console.log(`Initialized ${INITIAL_CREDITS} credits for user ${userId}`);
  }

  return NextResponse.json({ ok: true });
}
```

Then configure the webhook in Clerk Dashboard:
- Endpoint: `https://motionease.app/api/webhooks/clerk`
- Events: `user.created`

### D. Decide on Remotion Bundle Strategy

**Option A (Recommended for Stage 1):**
```bash
# 1. Build your Remotion bundle
cd your-remotion-project
npx remotion bundle src/index.tsx --out-dir ./bundle

# 2. Upload to S3
aws s3 sync ./bundle s3://motionease-assets/remotion-bundle/v1/ \
  --acl public-read \
  --region us-east-1

# 3. Update env var in Vercel:
REMOTION_BUNDLE_URL=https://motionease-assets.s3.amazonaws.com/remotion-bundle/v1/index.html
```

**Option B (Alternative — bundle in installer):**
- Include bundle files in the Inno Setup installer package
- Use `REMOTION_BUNDLE_PATH` env var instead of `REMOTION_BUNDLE_URL`
- Larger installer (~50–200 MB) but fully offline capable

**Recommendation:** Use Option A for faster updates and smaller installs.

### E. Build Installer and Upload to S3

**On Windows (Inno Setup required):**

```bash
# 1. Build the Windows Service executable
cd local-server
npm run build-exe
# Produces: dist/motionease-server.exe

# 2. Build the UXP plugin
cd ../plugin
npm run package-ccx
# Produces: dist/motionease-plugin.ccx

# 3. Build the installer
# (Use Inno Setup 6 with installer/motionease-setup.iss)
# Produces: dist/MotionEase-Premiere-Setup-v1.0.0.exe

# 4. Upload to S3
aws s3 cp dist/MotionEase-Premiere-Setup-v1.0.0.exe \
  s3://motionease-assets/installers/windows/MotionEase-Premiere-Setup-v1.0.0.exe \
  --acl public-read

# 5. Get the public URL and add to Vercel:
INSTALLER_WINDOWS_URL=https://motionease-assets.s3.amazonaws.com/installers/windows/MotionEase-Premiere-Setup-v1.0.0.exe
```

### F. Verify All Routes Work

```bash
# 1. Start local server
cd local-server && npm install && node server.js

# 2. Create a test Clerk JWT (you need a real one from your Clerk instance)
# or use a tool like jwt.io to create a test token with claims:
# {
#   "sub": "user_test123",
#   "email": "test@example.com"
# }

# 3. Test validate endpoint
curl -X POST http://127.0.0.1:3847/health

# 4. Test auth status (will fail until you authenticate via browser)
curl http://127.0.0.1:3847/auth-status

# 5. Test compositions proxy
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://127.0.0.1:3847/compositions

# 6. Test bundle-url proxy
curl http://127.0.0.1:3847/bundle-url

# 7. Test Vercel routes (after deploying)
curl https://motionease.app/api/desktop/download?platform=windows -L
curl https://motionease.app/api/desktop/bundle-url
```

---

## Files Modified/Created

### motionease-uxp (this repo)

**Modified:**
- `local-server/server.js` — Added CLI flag handling + proxy routes
- `plugin/src/components/RenderPanel.jsx` — Dynamic compositions & bundle URL fetching
- `nextjs/app/api/desktop/validate/route.ts` — Fixed JWT verification (jose library)
- `nextjs/app/api/desktop/deduct/route.ts` — Fixed JWT verification
- `nextjs/app/api/desktop/download/route.ts` — Use env var for S3 URL

**Created:**
- `local-server/.env` — MOTIONEASE_API_URL configuration
- `nextjs/app/api/desktop/compositions/route.ts` — User's compositions endpoint
- `nextjs/app/api/desktop/bundle-url/route.ts` — Bundle URL endpoint
- `INTEGRATION_STEPS.md` — This file

### motionease.app (user's main repo)

**To copy from motionease-uxp:**
- `nextjs/app/desktop-auth/page.tsx` → `app/desktop-auth/page.tsx`
- `nextjs/app/desktop-auth/DesktopAuthClient.tsx` → `app/desktop-auth/DesktopAuthClient.tsx`
- `nextjs/app/api/desktop/` → `app/api/desktop/` (all 5 routes)
- `nextjs/components/DownloadDesktopButton.tsx` → `components/DownloadDesktopButton.tsx`

**To create/update:**
- Add `DownloadDesktopButton` to account settings page
- Create/update Clerk webhook handler for credit initialization
- Deploy to Vercel with new env vars

---

## Summary

✅ **Tasks 1–3 Complete:** Clerk JWT created, local server updated, all Next.js routes implemented.

✅ **Tasks 5–6 In Progress:** UXP panel now fetches data dynamically; bundle strategy ready for Option A.

⏳ **Task 4 (Credits Webhook):** User needs to create webhook handler in motionease.app.

⏳ **Task 7 (Installer Distribution):** User needs to build bundle, create installer, upload to S3.

⏳ **Task 8 (Full Testing):** Local testing can begin once Routes A–C are complete.

**Next:** Complete steps A–F above, then we can do full integration testing.
