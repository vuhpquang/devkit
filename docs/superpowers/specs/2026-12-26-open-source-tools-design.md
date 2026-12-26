# Open-source tools: 29 more

Asked for on 2026-12-26: Mermaid, Excalidraw and other open-source tools, an empty editor for quick search, replace and
format, and an ESLint playground like typescript-eslint.io/play. The owner approved the whole list at once and asked for
it to be built, released and deployed; the drawing round on a canvas was skipped, every screen uses the existing tool frame.

## What was added

| Group | Tools |
|---|---|
| Playgrounds (new, first) | Scratchpad, Mermaid, Excalidraw, ESLint, TypeScript, SQLite |
| Formatters | jq / JSONPath, Minifier |
| Converters | JSON → Types, cURL → Code, SCSS → CSS, .env, px ↔ rem |
| Encoders | JWT Signer, Certificate Viewer, Protobuf Decoder |
| Generators | Bcrypt, QR Code, JSON Schema (Hash gained SHA-512, HMAC, files, checksum compare) |
| Text | Unicode Inspector, Slug & Diacritics |
| Design | CSS Playground, Contrast Checker, Code Screenshot, SVG Optimizer, App Icon Maker, Photo Metadata |
| Network, offline | Subnet Calculator, HTTP Status Codes |

Left out: draw.io (an embedded site, not a library) and Graphviz (Mermaid covers it).

## Decisions

- Everything runs on the device: no CDN, no remote schema, no upload. "Show on a map" is a link the user clicks.
- Big libraries load when their tool opens (`*.heavy.ts`), so the web page stays small. See `CLAUDE.md`.
- ESLint and TypeScript share one worker, so typing never waits for them.
- Keys and passwords are never saved, unlike other input.
- SQLite works on a copy in memory; the file changes only through Save.
- Photo Metadata cuts segments out instead of re-encoding, and keeps orientation and the colour profile.
