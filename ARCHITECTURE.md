# MotionEase Premiere Pro Plugin — Architecture Guide

## Overview

```
┌─────────────────────────────────────────────────────────┐
│                  PREMIERE PRO 2026                       │
│  ┌──────────────────────────────────────────────────┐   │
│  │  UXP Panel (React + Spectrum Web Components)     │   │
│  │  • Auth UI  → Clerk PKCE via browser             │   │
│  │  • Render form → POST http://localhost:3847      │   │
│  │  • SSE progress stream from local server         │   │
│  │  • ppro API → auto-import ProRes to timeline     │   │
│  └──────────────────────┬───────────────────────────┘   │
└─────────────────────────┼───────────────────────────────┘
                          │ HTTP / SSE (localhost:3847)
                          ▼
┌─────────────────────────────────────────────────────────┐
│           Local Node.js Render Server (Windows)          │
│           (runs as Windows Service via node-windows)     │
│  • Validates session token with motionease.app/api       │
│  • Deducts render credit via Upstash Redis               │
│  • Spawns: npx remotion render --codec=prores            │
│  • Streams render progress via SSE                       │
│  • Returns output .mov file path                         │
└───────────────┬─────────────────────────────────────────┘
                │ HTTPS (token validation + credit check)
                ▼
┌─────────────────────────────────────────────────────────┐
│              MotionEase Next.js Backend                  │
│  • /api/desktop/validate  — verify Clerk session token   │
│  • /api/desktop/deduct    — deduct render credit (Redis) │
│  • /api/desktop/download  — serve installer .exe URL     │
└─────────────────────────────────────────────────────────┘
```

---

## 1. Authentication Flow

UXP panels cannot embed a full OAuth browser session, so we use a **PKCE device-auth redirect** via the user's default browser:

```
1. User clicks "Sign In" in the UXP panel.
2. Panel calls: uxp.shell.openExternal("https://motionease.app/desktop-auth?port=3847")
3. User logs in via Clerk on motionease.app in their real browser.
4. Next.js /desktop-auth page extracts the Clerk session JWT and
   POSTs it to: http://localhost:3847/auth-callback  (the local server).
5. Local server stores the token in an encrypted local file.
6. UXP panel polls GET /auth-status every 2s until { authenticated: true }.
7. Panel stores the token in UXP's localFileSystem storage for persistence.
```

**Why not embed Clerk directly in the panel?**
UXP's webview is sandboxed and cannot reliably handle third-party OAuth redirects
or cookie-based sessions. The browser handoff is the most robust approach.

**Token refresh:** The local server holds a long-lived Clerk session token (valid
for the Clerk session lifetime). When the panel starts, it hits GET /auth-status —
if the token is valid, no re-login required. If expired, the server returns
`{ authenticated: false, reason: "expired" }` and the panel prompts re-login.

---

## 2. UXP ↔ Local Server: REST + SSE (not WebSockets)

We use **HTTP REST + Server-Sent Events** instead of WebSockets for simplicity:

| Endpoint                  | Method | Purpose                                      |
|---------------------------|--------|----------------------------------------------|
| `/health`                 | GET    | Panel startup check — is server running?     |
| `/auth-status`            | GET    | Poll for auth completion / token validity    |
| `/auth-callback`          | POST   | Receives token from browser after Clerk auth |
| `/render`                 | POST   | Start a new Remotion render job              |
| `/render/:jobId/progress` | GET    | SSE stream of render progress (0–100%)       |
| `/render/:jobId/cancel`   | POST   | Cancel an in-progress render                 |
| `/jobs`                   | GET    | List recent jobs for this session            |

**Why REST over WebSockets?**
- UXP's `fetch` API is well-tested; the WebSocket API has known quirks in UXP.
- SSE is unidirectional (server→client) and perfectly suited for render progress.
- Simpler to debug with curl/Postman during development.

---

## 3. Render Job Lifecycle

```
Panel             Local Server          MotionEase API        Remotion
  │                    │                      │                   │
  │─── POST /render ──►│                      │                   │
  │                    │── POST /validate ────►│                   │
  │                    │◄─ { ok, credits } ───│                   │
  │                    │── POST /deduct ──────►│                   │
  │                    │◄─ { remaining } ──────│                   │
  │◄── { jobId } ──────│                      │                   │
  │                    │                      │                   │
  │─ GET /progress SSE►│                      │                   │
  │                    │── spawn remotion ────────────────────────►│
  │◄── progress: 10% ──│◄─────────────────────────────────────────│
  │◄── progress: 50% ──│◄─────────────────────────────────────────│
  │◄── progress: 100% ─│◄─────────────────────────────────────────│
  │                    │                      │                   │
  │◄── { filePath } ───│                      │                   │
  │                    │                      │                   │
  │── ppro.importFiles([filePath]) ──────────────────────────────►│
  │── ppro.insertClipToSequence(...) ────────────────────────────►│
```

---

## 4. Render Parameters (POST /render body)

```json
{
  "compositionId": "MyComp",          // Remotion composition ID
  "bundleUrl": "https://...",         // Pre-built Remotion bundle URL (from your CDN)
  "inputProps": {                     // Your template variables
    "text": "Hello World",
    "color": "#ff0000"
  },
  "outputDir": "C:\\Users\\...\\Desktop",
  "filename": "motionease-render-001.mov",
  "codec": "prores",                  // Always prores for Premiere
  "proResProfile": "standard"         // standard | hq | 4444
}
```

---

## 5. Windows Installer Strategy

The installer (built with Inno Setup) does **four things** in sequence:

1. **Copies** the Node.js server files + bundled Node runtime to `C:\Program Files\MotionEase\`.
2. **Installs** the render server as a Windows Service (`MotionEaseRender`) set to auto-start.
3. **Extracts** the `.ccx` plugin file to a temp directory.
4. **Silently invokes Adobe's Unified Plugin Installer Agent (UPIA)** to install the plugin:

```
"C:\Program Files\Common Files\Adobe\Adobe Desktop Common\
 RemoteComponents\UPI\UnifiedPluginInstallerAgent\
 UnifiedPluginInstallerAgent.exe" /install "C:\path\to\plugin.ccx"
```

**Key correction from legacy CEP workflow:**
UXP plugins (`.ccx`) do **not** require an Adobe developer certificate or any cryptographic
code-signing for independent distribution. This is a UXP-only behaviour — the old CEP `.zxp`
format required signing, but UXP does not.

The `.ccx` is simply a zip archive produced by the free **Adobe UXP Developer Tool (UDT)**.
UPIA handles the installation handshake with the Creative Cloud runtime silently, with no
prompts to the user and no developer mode registry key required.

---

## 6. Redis / Upstash Integration

The local server never talks to Redis directly (no Redis connection string on the user's
machine). All Redis operations go through your Next.js API:

```
Local Server → POST motionease.app/api/desktop/deduct
             ← { creditsRemaining: 42 }
```

This keeps secrets server-side and lets you change billing logic without updating the
desktop client.

---

## 6b. Packaging the `.ccx` with Adobe UXP Developer Tool (UDT)

Before building the installer, produce the `.ccx` with UDT:

```
1. Open Adobe UXP Developer Tool (free download from Adobe).
2. Click "Add Plugin" → point to your plugin's manifest.json.
3. Click "Package" → outputs motionease-plugin.ccx.
4. Place the .ccx in the installer's source_files/ folder.
```

No signing step, no certificate, no Adobe account required for the package step.
UDT just zips the plugin directory with the correct internal structure that UPIA expects.

---

## 7. Security Considerations

- The local server binds to **127.0.0.1 only** (never 0.0.0.0) to prevent LAN access.
- The Clerk session token is stored in an **AES-256 encrypted file** on disk
  (not in plain text, not in the registry).
- All communication between the panel and local server is over `http://localhost` —
  no TLS needed for loopback (TLS on localhost requires cert management which is
  worse UX than the threat model warrants).
- The local server validates the origin header on every request and rejects
  anything not from the UXP panel.
