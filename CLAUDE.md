# DevKit

Offline-first developer utilities (DevToys-style). Tauri 2 shell (`src-tauri/`, Rust) + React/TypeScript
frontend (`src/`). Public repo `vuhpquang/devkit`, branch `main`. Setup, structure and tool layout: `README.md`;
roadmap: `PLAN.md`.
Design system: `DESIGN.md` (look, tokens, components, render recipe, known gaps). Read it before UI work.

## Commands

- `npm run dev` (frontend only) · `npm run tauri dev` (native shell)
- Web version (devkit.vuhpquang.com): `npm run dev:web` · `npm run build:web` → `dist-web/` · deploy `scripts/deploy-web.sh` (see "Web version")
- Tests: `npm test` (vitest) and `cargo test` in `src-tauri/`; type-check `npx tsc --noEmit`
- Local bundle: `npm run tauri build -- --bundles app` → `src-tauri/target/release/bundle/macos/devkit.app`

## Rules

- One tool = one module registered in `src/tools/registry.ts`; the registry integration test lists them all.
- Online tools use free, keyless APIs and fail gracefully offline. Every host they call must be in the
  `http:default` `allow` list in `src-tauri/capabilities/default.json` (not in `tauri.conf.json` `plugins.http`:
  tauri-plugin-http 2.5 panics at launch on a scope there).
- Bundle id `com.quangvu.devkit` never changes (settings and the App Depot entry are keyed by it).

## Big open-source libraries

ESLint, TypeScript, Mermaid, Excalidraw, quicktype, jq, sql.js, Sass, Prettier… make some tools megabytes large. Spec:
`docs/superpowers/specs/2026-12-26-open-source-tools-design.md`.

- A file that imports one is named `*.heavy.ts(x)` or `*.heavy.worker.ts` and lives in `src/lib/heavy/` (`src/lib/code/` for
  ESLint + TypeScript). It is reached **only** through `import()` or a `Worker`, never a static import. On the web those
  chunks are not downloaded with the page: `web/sw.js` keeps each in the `devkit-big` cache after its first use, so a tool
  works offline once it has been opened. Everything else is precached (about 6.5 MB).
- `vite.heavy.ts` makes the Node-only ones build for a web view: Node's built-ins become `src/lib/code/nodeStub.js`
  (except `buffer` / `events` for `readable-stream`, which quicktype really runs), `eslint` its browser parts, jq gets its
  wasm URL, Excalidraw its fonts from `/excalidraw/fonts/` and never its CDN. `processShim.ts` stays the first import of the
  worker. After updating one of these packages, open its tool in a browser: the unit tests run in Node and don't see this.
- ESLint presets are the `flat/…` configs; the names without it are the old format and silently lose rules.
- Secrets (HMAC key, JWT signing key, passwords, bcrypt input) use `useState`, never `useSaved`.
- Photo Metadata removes metadata by dropping file segments (`exif/strip.ts`), never by re-encoding the picture.

## Web version (devkit.vuhpquang.com)

Same `src/`, built with `vite --mode web`, which sets `__WEB__`; read it as `isWeb` from `src/lib/platform.ts`, never
`inApp()` (false in `npm run dev` too). Live since 2026-12-26. Spec: `docs/superpowers/specs/2026-12-26-web-version-design.md`.

- 65 of the 72 tools run there. A tool that can't gets `appOnly: true` in its `ToolDef` (macOS tools, GitLab): it stays
  listed with a Mac app mark and opens `AppOnly.tsx`. A new tool works on the web by default, so check it there.
- `vite.web.ts`: each tool's code is loaded when opened (`lazyTools` turns `tools/<id>/index.tsx` into its definition; so
  `id`, `name`, `description` must be plain strings and `icon`, `component` plain identifiers, or the build fails), one
  HTML page per tool, `_headers` with the CSP, sitemap, service worker (`web/sw.js`, works offline after one visit).
- **CSP `connect-src` lists every host the page may call** (`CONNECT` in `vite.web.ts`). A new online tool adds its host
  there, uses `fetch` from `src/lib/http.ts`, and the API must allow CORS.
- `web/worker.ts` (Cloudflare Worker `devkit`, `web/wrangler.jsonc`): static files (unknown pages open the app, missing files are a 404, never the page) + plain http sent on to https (`web/https.ts`) + `GET /api/whois` (TCP 43; same-origin
  only, 20 lookups per minute per IP). IP Info uses ipwho.is there (ip-api.com's free API is http only).
- Images: `web/img-wasm` compiles `src-tauri/src/img_core.rs` to WebAssembly (`rustup target add wasm32-unknown-unknown`
  once), run in `src/lib/imageWorker.ts`; SVGs are drawn by the browser (`svgRaster.ts`), lossy WebP by `@jsquash/webp`.
- Address = open tool (`route.ts`), so no "last tool" and no ‹ › buttons. Browsers keep ⌘1…⌘9, ⌘D, Ctrl+Tab and ⌘[ ⌘]:
  the web uses ⌥0…⌥9 and ⌥D. Show keys through `Kbd` or `shortcut()`, which say Ctrl / Alt away from Apple devices.
- Under 720 px the sidebar is a drawer (`useNarrow`) and layouts stack (`max-[719px]:`); keep 360 px free of overflow.
- Usage: Pulse's `s.js`, source `devkit-web`; the Settings switch sets `window.pulseOff`.
- Deploying the web version is separate from an app release; do both when a change is for both.

## Platforms

- macOS: the release (`scripts/release.sh`, App Depot). Windows and Linux: `.github/workflows/desktop-build.yml`
  (manual; artifacts only, no release, no App Depot). Verify a Windows/Linux change there, not on the Mac.
- `macOnly: true` on a `ToolDef` hides the tool in the Windows/Linux apps (`toolRunsHere` in `src/lib/platform.ts`).
  The web keeps it listed with a Mac badge (`appOnly`). Use `macOnly` for anything that calls macOS paths or tools.
- `isApple()` decides ⌘ vs Ctrl labels and the launcher key (`LAUNCHER_SHORTCUT` in `src/app/launcher.ts`: ⌥Space on a
  Mac, Ctrl+Shift+Space elsewhere). Tests run with `navigator.platform` set to MacIntel (`src/test/setup.ts`).
- Key names in text always go through `shortcut()` or `Kbd`, the machine through `THIS_DEVICE` ("this Mac" / "this computer"),
  and a key handler reads `onlyMod()` / `favoritesUseAlt()`, never `metaKey` alone (`src/app/otherPlatforms.test.tsx`).
- Known gap: Windows/Linux `ping`, `lsof` and network tools are not ported yet.

## System tools (macOS)

Network Info, Port Inspector, DNS Switcher, Network Throttle, Hosts File and Ping & Traceroute call Rust commands
in `src-tauri/src/sys/` through the typed wrappers in `src/lib/system.ts` (they reject with `NotInApp` in a plain
browser, so `npm run dev` shows an explanation instead of crashing).

- Unprivileged commands: `sys::run` with an absolute program path and an argument list — never a shell.
- Root work (DNS, throttle, hosts): `sys::privileged` runs a `/bin/sh` script through the macOS administrator
  prompt. Scripts are built only from constants and values already validated into narrow types (parsed IPs,
  integers in range, a network service name `networksetup` itself listed, paths DevKit generated), each one
  `sh_quote`d. Never interpolate anything else. Cancelling the prompt → `"cancelled"` (`isCancelled`) → no error.
- Network Throttle (`sys/throttle.rs`): dummynet pipes 7101/7102 + pf anchor `com.apple/devkit` (the stock
  `/etc/pf.conf` has `dummynet-anchor "com.apple/*"`), loopback excluded, pf enabled with a token and released
  with it. A root watcher undoes everything when `$TMPDIR/devkit-throttle/off` appears (Turn off — no password),
  DevKit's PID exits, or the time limit passes. `cargo test` checks the rules with `pfctl -n`; the real effect needs
  the admin password, so verify by hand after changing it.
- Hosts: saved through a temp file; the old file is kept as `/etc/hosts.devkit-backup`; DNS cache flushed.
- Images (`src-tauri/src/img_core.rs`, Tauri commands in `img.rs`, binding `src/lib/image.ts`): decode PNG/JPEG/WebP/GIF/BMP/TIFF/ICO and SVG
  (resvg), resize (fit/fill/exact/percent, no upscaling of rasters unless asked), encode PNG/JPEG/WebP (lossy via
  libwebp, lossless)/GIF/BMP/TIFF/multi-size ICO. Bytes travel as a raw IPC body, options in the `x-devkit-options`
  header, the response is `u32 width, u32 height` (LE) + the file. WebKit can't encode WebP, hence Rust.
- JSON Format and JSON Diff are built on svelte-jsoneditor (`vanilla-jsoneditor`), wrapped once in
  `src/lib/jsoneditor/` (`JsonEditorView` takes any editor props via `options`; theme mapped to tokens in
  `jsoneditor.css`; `diff.ts` = structural diff, change list, split geometry). JSON Diff reproduces the owner's
  offline `jsoneditor.html` compare view. The old JSON Editor tool was merged into them; `TOOL_ALIASES` in
  `registry.ts` keeps its id (`json-editor` → `json-format`) working for favourites, recents and the last tool.
- Saved input: every tool keeps what the user typed, picked or toggled across launches. Use `useSaved(name, initial,
  { valid, prefer })` from `src/lib/saved.ts` instead of `useState` for user-set state (`valid` for every enum, `prefer`
  for hand-off text); it writes `devkit.input.<tool id>.<name>` on every change. TransformTool saves mode/input/wrap
  for all its tools. Not saved: results, errors, busy flags, generated values, image files, live system state, a
  draft of /etc/hosts. JSON Format/Diff save their documents themselves (`devkit.input.json-format.doc`,
  `devkit.input.json-diff.docs`) on every edit/open/copy/swap/sample. Settings → General → "Remember tool input" (on
  by default) turns it off and `clearSavedInput()` forgets every `devkit.input.*` key. A new tool uses `useSaved`
  from day one; test with `renderTool` / `savedValue` (`src/test/renderTool.tsx`).
- Keep-alive: the shell keeps the last `KEEP_ALIVE` (6) opened tools mounted, the others `hidden` + `inert`, so
  input survives switching (`useKeepAlive` in `App.tsx`). A hidden tool must not react to window-wide events or keep
  polling: gate paste listeners, Tauri `onDragDropEvent` and auto-refresh intervals on `useToolActive()`
  (`src/lib/toolActive.ts`); Image Converter/Resize, PNG Tint, SVG ↔ React and Port Inspector do. GitLab never loads by itself (no auto refresh, no load on open): only Load / Reload / ⌘R (handled by the tool while active, listed in `SHORTCUT_GROUPS`). It fetches only the user's own work, GraphQL first (`/api/graphql`, Bearer token; capability allows it): MRs = one `currentUser` query for all roles with head pipelines; Pipelines = `/users/:id/events` (REST) → one `projects(ids:)` query per 20 projects with titles and timings. If GitLab refuses a query, `gqlState` switches that tab to REST for the rest of the app run: Pipelines = that user's pipelines per project + details, MRs = 3 role lists + head pipeline per open MR (cached by head sha once finished). No project listing, no full scan. Every Load is capped at `REQUEST_BUDGET` (150) GET requests, `CONCURRENCY` 4, and the status line shows the count.
- Clipboard suggestions: when ⌘K opens (setting General → Clipboard, on by default) it reads the clipboard
  (`src/lib/clipboard.ts`: tauri-plugin-clipboard-manager in the app — WKWebView's `navigator.clipboard` would show a
  Paste prompt — `navigator.clipboard` in a browser) and `detectClipboard` (`src/app/clipboard.ts`, pure) lists the
  tools that fit as "From clipboard". Choosing one hands the text (+ TransformTool mode) over with `sendTo`; tools read
  it once on mount with `useHandoffText()` (`src/lib/toolActive.ts`, tool id from `ToolIdContext`): TransformTool,
  JWT, Timestamp, Cron, Color, cURL → Code, Certificate Viewer; JSON Format reads `takeHandoff` itself. A new detector = a rule in `detectClipboard`
  plus the target tool reading `useHandoffText()`. Spec: `docs/superpowers/specs/2026-11-23-clipboard-and-launcher-design.md`.
- ⌥Space launcher (General → Launcher, on by default): the main window registers `Alt+Space` with
  tauri-plugin-global-shortcut (`src/app/launcher.ts`, `useLauncher`; failure → shown under the switch) and toggles a
  second window `launcher` (`tauri.conf.json`: hidden, transparent — needs `macOSPrivateApi` + the `macos-private-api`
  feature — no decorations, always on top; loads `index.html?launcher` → `LauncherWindow.tsx`, the ⌘K `PalettePanel`
  alone, remounted on each show). It has its own capability (`capabilities/launcher.json`: hide itself, read the
  clipboard). Choosing emits `launcher:open` to `main`, which shows itself and opens the tool. Rust (`lib.rs`): the main
  window hides on close (probes stop) instead of closing, the Dock icon (`RunEvent::Reopen`) shows it again, the
  launcher hides when it loses focus. Quickcast uses ⌘Space, so ⌥Space is free on the owner's Mac.
  macOS disk is case-insensitive: `launcher.ts` and `LauncherWindow.tsx` must keep different names.
- HTML / Word Diff (`src/tools/html-word-diff/`): `html.ts` and `docx.ts` (fflate + DOMParser; counts Word's list numbers
  itself) turn a file into `Block[]` (`model.ts`), `compare.ts` (pure) aligns paragraphs (exact anchors, then similarity) and
  diffs words. Text only, never formatting. Placeholders (`${x}`, `……`, `[x]`) match each other; one facing nothing is a
  difference. Automatic list numbers are ignored, two typed ones are compared. Saved: the parsed blocks (`docs`), not the
  file; Reload reads the paths again, which the fs scope only allows until DevKit quits. Tests use made-up contracts: this
  repo is public, never add a real one. Spec: `docs/superpowers/specs/2026-12-25-html-word-diff-design.md`.
- Tool → tool hand-off: `sendTo(id, payload)` / `takeHandoff(id)` (`src/app/handoff.ts`); the shell opens and
  remounts the target. SVG ↔ React → Image Converter → Image Resize use it.
- Usage analytics (Pulse, hub rule `.claude/rules/pulse.md`): `src-tauri/src/pulse.rs` queues events on disk
  (`<app data>/pulse-queue.json`, ≤ 1000; ≤ 500/day; install id = random UUID in `pulse-state.json`) and posts them
  from Rust to `https://pulse.vuhpquang.com/e` (source `devkit`; the webview can't: Pulse's CORS only allows the
  owner's sites, so it is not in the `http:default` scope) 10 s after launch, then hourly and at quit, ≤ 100 per
  request, backing off 1 min → 6 h; offline the queue just waits. Events: `app_launched`, `app_updated {from,to}`,
  `feature_opened {feature}` = the tool id in snake_case, sent by `useToolOpenedEvent` (`src/app/pulse.ts`, same
  tool within 5 s counts once). Never tool input or output. Settings → Updates → Privacy "Share anonymous usage
  data" (`shareUsage`, on by default, kept by Reset) is synced to Rust with `pulse_configure`; off deletes the queue.
  Debug builds send and write nothing unless `DEVKIT_PULSE_SEND=1` (`DEVKIT_PULSE_URL` points them elsewhere).
- HTTP scope additions: `api.github.com` (updates), `speed.cloudflare.com` (Speed Test), `https://*/api/v4/*` +
  `http://localhost:*/api/v4/*` (GitLab, token in the `PRIVATE-TOKEN` header).

## UI

- Palette comes from the app icon: charcoal (`#161A23`→`#2C3445`) + amber (`#F5A524`/`#FFC861`). Every colour,
  type size and radius is a token in `src/index.css` (`:root` / `.dark`, exposed to Tailwind as `bg-surface`,
  `text-fg-muted`, `bg-accent`, …). No raw hex or `zinc-*` in components; a new value = a new token.
  Amber is a fill (primary buttons, charcoal text on it); amber *text* uses `text-accent-text`.
- Fonts are the system ones (SF Pro / SF Mono, offline). Body 13 px, editors 13 px mono.
- Every tool builds from `src/lib/ui` only: `TransformTool` (live input → output with modes, used by the
  formatters/converters/encoders; a mode may be async), `EditorPane` (CodeMirror 6 + Paste/Clear/Copy + status line; ⌘F finds and
  replaces in every editor, `lang` colours it), `Slider`, `ColorField`, `Split` (`stack` = the page scrolls on a phone), `LookupBar`
  (online tools, Enter runs), `Panel`, `KeyValueList`, `Segmented`, `Toggle` (pressed buttons: flags, record
  types, bits), `Switch`, `Button`, `EmptyState`, `Notice`. Don't hand-roll a variant of one of these in a tool.
  Local tools update as you type; only online tools have a submit button.
- `ToolDef` needs `description` and a lucide `icon`; they show in the header, home grid, sidebar and ⌘K.
- Shell: `src/app/` — Sidebar (search, Favorites, categories; modes Shown / Hidden / Auto-hide, toggle ⌘E, ⌃⌘S kept as an alias the page always handles),
  Home grid, ⌘K palette (arrows; Favorites, then Recent, then the rest; hidden tools still found), ⌘D toggles
  favorite. Favorites (`devkit.favorites`, ordered): hover star on every sidebar row and Home card, native right-click
  menu (`toolMenu.ts`, Tauri `Menu.popup`; the browser keeps its own menu), reorder in the sidebar by dragging
  (pointer events, not HTML5 DnD) or ⌥↑ / ⌥↓ / Move Up·Down; drag any category row onto Favorites (or the drop zone
  shown while dragging with no favorites) to add it there (`useFavoriteDrag` in `Sidebar.tsx`, ghost + autoscroll);
  `moveIdBefore` in `prefs.tsx` is the pure model.
  ⌘0 = All tools, ⌘1…⌘9 = the first nine favorites; pressing ⌘ shows the numbers at once (hidden again by any other
  chord) on "All tools", the sidebar favorites and Home cards. Ctrl+Tab / Ctrl+Shift+Tab cycle the favorites like
  browser tabs; ⌘[ / ⌘] and the ‹ › buttons next to the sidebar toggle go back / forward through opened tools
  (`history.ts`, 50 entries). These navigation keys use a capture-phase listener so the focused editor can't take
  them (CodeMirror would indent on ⌘[ / ⌘]; Tab / Shift+Tab still indent).
  ⌘/ (Help → Keyboard Shortcuts) opens `ShortcutsSheet`; its list is `SHORTCUT_GROUPS` in `shortcuts.ts` — add a row there
  whenever a shortcut is added. `favorites.ts`: `useFavoriteTools` (the one ordered
  list all of these use), `useCmdHeld`, `numberShortcut`, `cycleFavorite`, `tabCycleDirection`.
  macOS has a case-insensitive disk: `favorites.ts`'s tests are `favoriteShortcuts.test.tsx`, not `favorites.test.tsx`
  (that name is `Favorites.test.tsx`).
- Settings (⌘,) is a sheet in the window (`SettingsView.tsx`), panes in app-shell order: General, Tools
  (show/hide each tool, online tools off = no network), Editor (font size, wrap, line numbers → `EditorDefaults`
  context in `lib/ui`), Updates, About. Model + validation: `settings.ts` (`parseSettings` drops bad fields).
- About follows app-shell's AboutView exactly (`About.tsx`: icon 112, name, tagline, `Version X (build)` — build =
  commit count from `vite.config.ts` — update status + button, What's New / Report Issue, author footer, 420 wide).
  Updates: `updater.tsx` checks GitHub `releases/latest` 10 s after launch and every 6 h (auto-check setting); App
  Depot installs, so the button opens the release page. What's New (`WhatsNew.tsx`) opens once after the version
  goes up, silent on first run (`devkit.whatsNew.lastVersion`).
- Native menu: `src-tauri/src/menu.rs` (About, Check for Updates…, Settings… ⌘,, Find a Tool ⌘K, Toggle Sidebar
  ⌘E, Keyboard Shortcuts ⌘/, What's New, Report an Issue; Edit menu kept so ⌘C/⌘V work in the webview). Items reach the page as a `menu`
  event (`src/app/menuEvents.ts`); inside the app the page doesn't also handle ⌘K / ⌘, / ⌘E / ⌘/.
- localStorage keys (never rename): `devkit.theme`, `devkit.lastTool`, `devkit.favorites`, `devkit.recent`,
  `devkit.settings`, `devkit.whatsNew.lastVersion`, `devkit.jsonEditor.split`, `devkit.jsonFormat`
  (view, indent, big numbers, schema), `devkit.input.*` (saved tool input, see above), `devkit.gitlab` (token stays on
  this Mac).
- DevKit is a **public** repo: tools ported from the owner's work scripts (GitLab dashboard) carry no company
  hosts, user names or group names — the user types them in the app.
- Window: overlay title bar (`titleBarStyle: Overlay`, traffic lights at 18,24). The 52 px strip at the top of the
  sidebar and the tool header carry `data-tauri-drag-region` (needs `core:window:allow-start-dragging`).
- Look at it before calling UI done: `npm run dev`, then light + dark at 1200×780 (Playwright works against
  `localhost:1420`); the native title bar only shows in the `.app`.

## Release

```bash
INSTALL=1 scripts/release.sh X.Y.Z notes.md    # home: push main + tag, GitHub release (Latest), install
PUBLISH=0 INSTALL=1 scripts/release.sh X.Y.Z notes.md   # office: commit + tag locally, install
DRY_RUN=1 scripts/release.sh X.Y.Z notes.md    # build + verify only
```

It bumps `package.json`/`package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`/`Cargo.lock`,
runs `npm test` + `cargo test`, builds the `.app`, verifies the signature and designated requirement, zips
`build/DevKit-X.Y.Z.zip`, commits `release: vX.Y.Z`, tags, pushes and creates the GitHub release.
Once published it deletes `build/` and `src-tauri/target/` (not with `PUBLISH=0`). `dist/` stays: `cargo test` needs it.
Notes are user-facing (`## What's new` / `## Fixes`).

Then from the hub root: `scripts/depot-publish.sh devkit` (must print `published`).

Windows and Linux files are not part of `release.sh`. After the release exists, attach them from GitHub Actions:
Actions → "Desktop build (Windows, Linux)" → Run workflow → `release_tag` = `vX.Y.Z` (or
`gh workflow run desktop-build.yml -f release_tag=vX.Y.Z`). It builds the tag and uploads
`DevKit-windows-x64.msi`, `DevKit-windows-x64-setup.exe`, `DevKit-linux-x64.deb`, `DevKit-linux-x64.AppImage`
(stable names, no version) to that release. The portfolio's project data (`downloads` in `projects.ts`) links to them.

## Signing and updates

- Signed with the self-signed **DevKit Self-Signed** identity (`bundle.macOS.signingIdentity` in
  `tauri.conf.json`). Created once by `scripts/make-signing-identity.sh`; backup in `~/.config/devkit-signing/`
  (never commit it, never print the password). New Mac: import the `.p12` from there.
- `scripts/release-requirement.txt` pins the designated requirement. The release fails if a build doesn't match:
  installed copies and the App Depot catalog `signer` would reject it. Losing the identity = installed
  copies can't be updated in place.
- There is no in-app updater. **App Depot** (macOS) installs and updates DevKit from the GitHub release asset
  (`installMode: managed`, hub `docs/app-depot-apps.json`, slug `devkit`).
