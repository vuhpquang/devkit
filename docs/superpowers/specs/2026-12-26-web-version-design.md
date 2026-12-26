# DevKit on the web (devkit.vuhpquang.com)

Status: approved by the owner 2026-12-26 (approach and scope in chat, "ok làm hết đi"), built the same day.

## Goal

The tools that don't need macOS, at an address anyone can open, on a computer or a phone. What people paste stays in their
browser. One codebase: a new tool appears in the app and on the web.

## Approach

One source, two builds. `vite build --mode web` sets a build-time flag; the output is static files on a Cloudflare Worker,
like Arcade. Considered: a separate web repo (every fix done twice) and a server that runs the app's Rust commands
(pasted data would leave the browser, and a server to keep).

## Scope

- 36 tools: 30 local, 6 online (npm, DNS, Currency, Speed Test directly; IP Info through ipwho.is; WHOIS through the Worker).
- 7 listed as "Mac app": Network Info, Port Inspector, DNS Switcher, Network Throttle, Hosts File, Ping & Traceroute, and
  GitLab (needs a token and a server that accepts calls from this site).
- Image Converter and Resize: the app's own Rust code as WebAssembly, so results match. Two differences: the browser draws
  SVGs (it has the fonts), and size is limited by the browser's memory and canvas.
- Not on the web: ⌥Space launcher, native menus, update checks, reopening files by path.

## Decisions

- Address per tool; `/` is always All tools. Page titles and link previews per tool.
- Favorite keys are ⌥0…⌥9 and ⌥D, because browsers use ⌘1…⌘9 and ⌘D.
- Clipboard suggestions start switched off: browsers ask for permission before a page may read the clipboard.
- A content security policy allows only the hosts the online tools need, so a page bug can't send pasted data elsewhere.
- WHOIS endpoint: GET only, same-origin only, strict domain check, referral only to a host name from IANA, 10 s and 256 KB
  limits, 20 lookups per minute per IP, nothing logged.
- Phone layout built without a design canvas round: the owner asked to go straight through.
