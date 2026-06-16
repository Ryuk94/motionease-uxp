# MotionEase UXP

MotionEase UXP is a Windows-first Premiere Pro companion project with two parts:

- a UXP panel package for Premiere Pro
- a local render server plus installer for Windows

The repo is organized to keep the panel, server, and installer separate so each piece can be built and tested independently.

The UXP panel ships a polished, component-driven UI (design tokens, circular
render progress, live ETA, toasts, render history) and is backed by an
**autonomous test suite** — 70 tests covering the panel logic and the render
server with the Premiere host and child processes mocked. See
[`TESTING.md`](TESTING.md).

## Repository Layout

- `plugin/` - UXP panel source, manifest, and packaging scripts
- `local-server/` - local render server source and Windows service helpers
- `installer/` - Inno Setup script for the Windows installer
- `dist/` - build outputs

## Requirements

- Windows 10 or newer
- Adobe Creative Cloud
- Adobe Premiere Pro 2026 or newer
- Node.js 18+
- Inno Setup 6

## Build

Build the server executable:

```powershell
cd local-server
npm install
npm run build-exe
```

Build the UXP package:

```powershell
cd plugin
npm install
npm run package   # generates icons, bundles, and zips the .ccx
```

## Test

```bash
cd plugin        && npm run verify   # tests + production build
cd local-server  && npm test         # render-server integration tests
```

Compile the installer:

```powershell
"C:\Users\james\AppData\Local\Programs\Inno Setup 6\ISCC.exe" installer\motionease-setup.iss
```

## Outputs

- `dist/motionease-server.exe`
- `dist/motionease-plugin.ccx`
- `dist/MotionEase-Premiere-Setup-v1.0.0.exe`

## Notes

- The installer is meant to install both the server and the UXP panel.
- The server listens locally on `127.0.0.1:3847`.
- The panel requests are limited to MotionEase domains and the local server.
