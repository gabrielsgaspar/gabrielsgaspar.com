# 0003: Songs atlas as a static page with committed JSON

- Date: 2026-12-17
- Status: accepted

## Context

Gabriel asked for an app on the site that maps the research-songs data: song counts per country, the average score per country on any of the 38 topics, and samples of songs per country in four score ranges. He asked for no GCS or BigQuery integration, for the data to live on GitHub, and for the research-songs repository to stay untouched.

## Decision

- **Where it lives:** `songs.html`, a page under Projects ("What the world sings about"). Projects, the home page's selected work and the Songs paper on Research link to it. Its script and styles are `assets/atlas.js` and `assets/atlas.css`.
- **Data:** `scripts/export_songs_atlas.py` reads the newest analysis release and writes `data/songs-atlas/` (contract: `docs/data/songs-atlas.md`). The JSON is committed. There is no build step and no live connection to any data store.
- **What is published:**
  - Per country: song counts, years and topic averages.
  - Per sampled song: title, artist, year and its score on one topic.
  - Never lyrics, internal ids or source links. The research repository's own rules allow this: no lyric text, and artist names belong to public artists.
- **Sampling:**
  - Up to 50 songs per country, topic and bucket. The buckets are above 75, 40 to 60, 20 to 30 and below 20, as Gabriel asked.
  - Each draw is seeded, spread round-robin across decades, and takes at most two songs per artist.
  - This shows the range of a country's music rather than its most common decade or artist.
- **Averages:** shown only for countries with at least 100 scored songs. The rest are hatched "too few".
- **Map:**
  - Natural Earth 1:110m outlines, projected (Equal Earth) at export time into SVG paths. There's no map library and no external script.
  - Topic views colour countries in six equal-sized groups (sextiles), so a few outliers don't wash out the map. Counts use a log scale.
  - Countries without an outline (small states, historical states) are in the searchable table.

## Consequences

- The site stays static, and a refresh is one export run plus a commit.
- Each refresh adds about 9 MB (compressed) to the Git history. If refreshes become frequent, move the sample files to a release asset or a separate data branch.
- The export needs duckdb, pandas and numpy, unlike the other scripts, which use the standard library only. It's a manual tool, not part of the site.
- Revisit the 50-song cap if the page feels slow on mobile. The largest sample file is under 500 KB, about 100 KB gzipped.
