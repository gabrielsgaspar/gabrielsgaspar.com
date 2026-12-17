# 0002: Minimal, light-first design with a cobalt accent

- Date: 2026-11-28
- Status: accepted. Replaces the design choices in 0001.

## Context

The first prototype mixed a serif, a grotesque and monospace labels on a cream "paper" palette, with a Schelling simulation behind the hero and a song strip in every footer. Gabriel found it too busy, too old-fashioned and too obviously AI-made. He asked for a simpler site that leans light, follows a 60-30-10 colour split, and says who he is in a few lines.

## Decision

- **Type:** Geist for all text and Geist Mono for data, both from Google Fonts.
- **Colour, 60-30-10:**
  - 60%: white `#fbfbfa`.
  - 30%: ink `#16181d` with slate `#eff1f4`.
  - 10%: cobalt `#2e45e6`, used only for links, the status dot and focus.
  - Dark mode is opt-in: `#0d0e11` background, `#ecedef` text, `#8494ff` accent.
  - Every text pair passes WCAG AA.
- **Home page:** status line, name, two-line intro, contact icons (email, GitHub, LinkedIn, X, CV), round photo, three selected works, and "© year name" in the footer. No "last updated" date.
- **Motion:** a faint field of drifting data points behind the home page. Points near the cursor move aside and turn cobalt. It holds still for people who turn off motion in their system settings.
- **Kept from 0001:**
  - The regression-discontinuity loading bar.
  - Capi the capybara.
  - The photo that recoils on hover.
  - The research tabs and paper toys.
  - The Projects portfolio with the Charts of the World chart.
  - The About side-scroller.
- **Added:**
  - Copy email to clipboard.
  - A Cite button that copies BibTeX.
  - Page cross-fades with View Transitions, where supported.
  - A share card (`og.png`) and favicon.
  - An "outlier" 404 page.
  - Hover and focus details.
- **Removed:** the Schelling hero, the footer song strip, the "Currently" list and the long home index.

## Consequences

- The home page has little to maintain, and new material goes on the inner pages.
- The share card is a rendered image, so it has to be regenerated when the name, title or photo changes.
- `404.html`, the share-card URL and the favicon paths point at `/prototype/`. They move to the repo root when the redesign goes live (see the `shortcut:` comments).
- Revisit if the site gains enough writing that a reading-focused layout (longer measure, serif body text) would serve it better.
