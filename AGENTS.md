# AGENTS.md

The single source of rules for anyone, human or agent, working in this repo.

## What this is

Gabriel S. Gaspar's personal website, www.gabrielsgaspar.com. It is a static site on GitHub Pages, with no build step and no framework.
GitHub Pages serves the repo root from `main` at the custom domain in `CNAME`. `.nojekyll` turns off Jekyll, so files are served exactly as they are. `pages/` only holds redirects from the first version's URLs.

## Scope

- Do not edit `CNAME`, `.github/`, `AGENTS.md`, `CLAUDE.md` or `docs/decisions/` unless Gabriel asks. Say so and stop.
- Do not add a framework, build step or npm dependency without a decision record in `docs/decisions/`.
- Never commit secrets, API keys, lyrics or anyone's personal data. The chart data holds scores only (see `docs/data/`).

## Commands

- Preview: `python -m http.server 8123`, then open http://localhost:8123/. Locally, placeholders show. Add `?live=1` to see the page as visitors do.
- Check: `python scripts/check.py`. Every local link and asset must resolve. Run it before you say a task is done.

## Layout

| Path | What lives there |
|---|---|
| `*.html` | One file per page: `index`, `research`, `projects`, `about`, `songs` (the Songs atlas, under Projects), plus `404.html` (root-relative paths, because Pages serves it at any depth) |
| `pages/` | Redirects from the first version's URLs. Don't add pages here |
| `assets/site.css` | Design tokens (`:root`) and all shared styles |
| `assets/site.js` | Loaded in `<head>` on every page: live/preview switch, theme, loading bar, home point field, copy and toast helpers, copy email, Capi the capybara, portrait |
| `assets/research.js` | Research tabs, the Cite button, and the one toy per paper |
| `assets/icons.svg` | Icon sprite (Tabler, outline). Use `<svg class="i"><use href="assets/icons.svg#mail"/></svg>` |
| `assets/og.png`, `favicon.svg` | Share card (1200×630) and favicon. The share card is a rendered image: regenerate it if the name, title or photo changes |
| `assets/game.js` | The About side-scroller. Stops, zones and outfits are the arrays at the top |
| `resources/` | Images and PDFs |
| `data/` | JSON the site reads. Each file has a contract in `docs/data/` |
| `docs/decisions/` | Numbered decision records. Copy `TEMPLATE.md` |
| `scripts/` | Repo tools (Python standard library only) |

## Rules

- Look: Geist for text, Geist Mono for data. Colours split 60-30-10: white `--paper`, ink `--ink` with slate `--paper-2`, and cobalt `--accent`, used only for links, the status dot and focus. Light mode is the default; dark mode is opt-in.
- Colours come from the tokens in `site.css`. Canvas code reads them through `GG.colors()`. The game's pixel world is the one exception, with its own palette.
- Keep the home page short: status line, name, two-line intro, contact icons, photo, three selected works. New material goes on the inner pages.
- Icons come from `icons.svg`. Never add an icon font or a second icon set. An icon-only link needs an `aria-label` and a hover label.
- Text must meet WCAG AA contrast (4.5:1) in both modes. Check new colour pairs before using them.
- Every page works in light and dark mode, at 375px width, and with reduced motion (animations still or off).
- Copy that isn't final is wrapped in `<span class="ph">[...]</span>`. A block that only makes sense once finished gets `data-unfinished`. On the live domain both are hidden, and so are links with `href="#"`. They show on localhost and with `?preview=1`. Only Gabriel writes final copy. Never invent facts about him.
- Every resource loads over `https://` (no mixed content). External scripts and styles come only from Google Fonts.
- Write plain prose. No "·" separators in body text, no section numbering, no ALL-CAPS labels. Monospace is for data (axes, readouts), not decoration.
- A shortcut with a known limit gets a code comment: `shortcut: <the limit>, <when to upgrade>`.
- A mistake that happens twice gets a check in `scripts/check.py`, not a new sentence here.

## Git

- `main` deploys to the live site. Work on a branch and open a pull request that does one thing.
- A task is done when `scripts/check.py` passes and the change has been looked at in a browser.

## Talking to Gabriel

End each report with two lines: "What changed:" and "What you do next:".
