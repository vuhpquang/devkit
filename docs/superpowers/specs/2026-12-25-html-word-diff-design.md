# HTML / Word Diff

**Why:** a contract arrives as a Word / Google Docs file and is rebuilt by hand as an HTML template. Checking that the
two say the same thing by eye is slow, and a plain text diff drowns in template variables and list numbers.

**Picked look** (2026-12-25, canvas <https://claude.ai/artifact/28S7k8WPjJtGG9UnyJjeqK>): direction B + the list of C.

## Approaches

| | Trade-off |
|---|---|
| A. Two separate pages, scroll synced by paragraph | Closest to two open files; paragraphs of different length drift by a few lines |
| **B. One scroller, one row per paragraph pair (picked)** | Always level by construction; the side missing a paragraph shows a hatched gap |
| C. B plus a list of differences (**picked as a toggle**) | Fast to step through; narrower columns while open |

## Behaviour

- Open or drop `.html` / `.htm` / `.docx`, on either side (two HTML versions work too). Offline; Google Docs = download as `.docx`.
- Compares text only, never formatting. Ignored: whitespace, quote and dash style, automatic list numbers
  (two *typed* numbers are compared).
- Placeholders (`${x}`, `{{x}}`, `……`, `____`, `[x]`, `[…]`) match each other and are not differences. A placeholder
  facing nothing is one ("Missing placeholder"). Two different variable names still match; the tooltip shows the other side.
- Paragraphs are aligned by exact matches first, then by similarity inside the gaps; words are diffed inside a pair.
- Tracked changes in Word are read as accepted; headers, footers, footnotes and comments are not compared.
- The parsed text, both toggles and file names are saved like every tool's input. Reload reads the files again from disk
  (paths are only readable until DevKit quits; after that, open them again).

## Not doing

Google sign-in, format comparison, editing or merging, `.doc`, PDF.
