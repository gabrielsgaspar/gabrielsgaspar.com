# 0001: Plain static site; the redesign lives in prototype/

- Date: 2026-11-27
- Status: accepted. The design choices below were replaced by 0002; the static-site decision still stands.

## Context

The old site is Bootstrap pages with the navbar copied into every file. The redesign needs canvas interactives (loading bar, Schelling hero, paper toys, side-scroller) and a weekly chart, and it has to stay free to host on GitHub Pages.

## Decision

Keep plain HTML, CSS and JavaScript with no build step. Build the redesign in `prototype/` next to the live site, and swap it in once the copy is final.

Design choices so far:
- The loading bar is a regression discontinuity.
- The hero runs Schelling's segregation model.
- Capi, a capybara, is the chat bot. Its answers are placeholders for now.
- Research has tabs: Publications, Working papers, Work in progress. Each paper has a small toy.
- Projects is a portfolio, and Charts of the World is an interactive chart.
- About is a side-scroller: São Luís, Brasília, Georgetown, World Bank, LSE, Sciences Po (remote), LBS, Synthesis Partners.

## Consequences

- No dependencies to update, and any agent can preview the site with `python -m http.server`.
- The nav and footer are repeated in each page. That's fine for four pages.
- Revisit, probably moving to Astro, when there are more than about six pages, or when papers and projects should come from data files instead of HTML.
