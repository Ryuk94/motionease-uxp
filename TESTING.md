# Testing & CI — MotionEase Desktop Plugin

This repo ships an **autonomous test workflow** that validates the entire plugin
logic *without* Premiere Pro. Premiere can't run in CI (or a cloud dev box), so
the host APIs are mocked and the render server is exercised with injected I/O.
What you still need a real machine for is the final visual/host sanity check —
everything else is covered here.

```
70 automated tests
├── plugin/        56 tests  (Jest + Testing Library, jsdom)
└── local-server/  14 tests  (node:test + supertest)
```

## Run everything

```bash
# UXP panel — unit + component tests, then a production build
cd plugin && npm run verify

# Local render server — integration tests
cd local-server && npm test
```

Or prime a fresh clone / cloud session in one shot:

```bash
bash scripts/setup.sh   # installs deps in both packages
```

## What's covered

### Plugin (`plugin/test/`)
| Suite | What it proves |
|-------|----------------|
| `lib/format.test.js` | Duration/percent/path formatting, JSON-prop validation, output filenames |
| `lib/progress.test.js` | Parsing Remotion progress lines (fractions, %, phases) |
| `lib/renderMachine.test.js` | Every render lifecycle transition (monotonic progress, import, error, cancel, reset) |
| `lib/api.test.js` | URL building, body serialisation, error surfacing — via an injected `fetch` |
| `lib/host.test.js` | `ppro` import + insert-at-playhead logic against a mock host |
| `components/App.test.jsx` | Routing between offline / auth / render states; sign-out |
| `components/AuthPanel.test.jsx` | Browser hand-off + poll-until-authenticated |
| `components/RenderPanel.test.jsx` | **Full render**: start → SSE progress → complete → import → history; invalid props, errors, cancel, out-of-credits |

UXP host modules are mocked in `plugin/test/mocks/` and `EventSource` is faked in
`plugin/test/setup.js` so render streaming can be driven deterministically.

### Local server (`local-server/test/`)
The Express app is built by `createApp({ fetchImpl, spawnImpl, tokenFile })`, so
the motionease.app API, the `npx remotion render` child process, and the
encrypted token file are all injectable. Tests cover the auth lifecycle, credit
gating (402), the proxy routes, and a full render job driven by a fake process
through to the SSE `complete` event.

> The production boot path is unchanged: running `node server.js` (or the Windows
> service) still binds `127.0.0.1:3847`. The listener is only suppressed under
> `NODE_ENV=test`.

## CI

`.github/workflows/ci.yml` runs both suites on every push and PR (Node 20), builds
the production bundle, and uploads coverage. Coverage thresholds are enforced in
`plugin/jest.config.js`.

## The one thing that needs a real machine

Install the `.ccx` via the Adobe UXP Developer Tool against Premiere Pro 2026 and
confirm: the panel renders, sign-in opens the browser, a render imports onto the
timeline. The automated suite already guarantees the logic behind each of these.
