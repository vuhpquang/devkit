# DevKit Windows and Linux builds (plan)

Goal: a Windows (`.msi`, `.exe`) and a Linux (`.deb`, `.AppImage`) bundle that runs. No App Depot entry and no
GitHub release yet (owner, 2026-12-26). No test machine: verification is CI + unit tests.

## Steps

1. Hide macOS-only tools off the Mac: `macOnly` on Network Info, Port Inspector, DNS Switcher, Network Throttle,
   Hosts File, Ping & Traceroute; `toolRunsHere` in `src/lib/platform.ts`; restored last tool falls back to home.
2. Shortcut labels per OS: `isApple()` drives ⌘/Ctrl; launcher key Ctrl+Shift+Space off the Mac (Alt+Space is the
   Windows system menu).
3. Rust app menu: Services / Hide / Show All only on macOS (`src-tauri/src/menu.rs`).
4. Manual CI workflow `.github/workflows/desktop-build.yml`: tests on Ubuntu, bundles on Windows (msi, nsis) and
   Ubuntu (deb, AppImage). Uploads artifacts only.
5. Tests: vitest (Mac platform pinned in `src/test/setup.ts`), `cargo test` on macOS, `npm run build`, `build:web`.

## Decided

- Windows installer unsigned for now (SmartScreen warns). A code-signing certificate is a later decision.
- Port Inspector and Ping & Traceroute are hidden off the Mac, not ported (their commands are macOS paths).
- The launcher key on Windows/Linux is Ctrl+Shift+Space.

## Not verified here

- Windows and Linux compilation: `cargo check --target x86_64-pc-windows-msvc` fails in `ring` on this Mac (no MSVC
  C toolchain); Linux needs webkit2gtk. Only the CI run proves these.
- The UI on Windows/Linux was not rendered; labels and the hidden tools are covered by unit tests only.

## Later

- App Depot entries for the Windows/Linux builds; a release script that publishes them.
- Port the hidden tools (lsof/netstat, ping flags) and replace the remaining hard-coded "⌘" text.
