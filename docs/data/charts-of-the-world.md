# Data contract: `data/charts-of-the-world.json`

The Charts of the World chart on the Projects page reads this file, and so does the footer strip later.
For now the chart uses seeded dummy data (`gen()` in `projects.html`). When this file exists, replace `gen()` with a fetch of it.

## Producer

An export step in `research-songs` that doesn't exist yet. That pipeline scores songs on topics `T01..T38` in 7 families (`topics-v3.0`, `resources/topics.toml`), on a 0–100 scale, and its unit of time is the release year.
A weekly chart needs two new things: a weekly top-songs source per country, and an export that averages scores by region, week and dimension into this file.

## Schema

```json
{
  "version": "charts-v0",
  "topics_version": "topics-v3.0",
  "generated_at": "2026-11-23T09:00:00Z",
  "weeks": ["2025-12-01", "2025-12-08"],
  "dimensions": [{ "id": "A", "label": "Romantic love" }],
  "regions": [{ "id": "WLD", "label": "World" }, { "id": "BRA", "label": "Brazil" }],
  "series": { "BRA": { "A": [51.2, 49.8] } }
}
```

- `weeks`: ISO dates of Mondays, oldest first. At most 104 entries.
- `dimensions`: topic families or single topics. Ids and labels are copied from `topics.toml` by the export script, never typed by hand.
- `regions`: ISO3 codes, matching `country_iso3` in research-songs. `WLD` is the average across all countries.
- `series[region][dimension]`: one number per week, from 0 to 100, or `null` when there's no data. Its length equals the length of `weeks`.
- No lyrics, song titles or ids. Scores only, because this repo is public.
- Size: keep under 500 KB.
