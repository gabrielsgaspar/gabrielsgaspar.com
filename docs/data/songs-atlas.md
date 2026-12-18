# Data contract: `data/songs-atlas/`

`songs.html` (script `assets/atlas.js`) reads these files. `scripts/export_songs_atlas.py` writes all of them in one run from a research-songs analysis release, and nothing else changes them. To refresh the data, run the export again (see the script's docstring) and commit the folder.

## Producer

The export only reads from the research-songs repository and data folder; it never writes there.

- `analysis/<release>/songs.parquet`: scores (`T01`–`T38`, integers 0–100), years and ids of the eligible songs.
- `analysis/<release>/country_year.parquet`: country names. The export fills 13 names the release leaves empty, among them historical states such as `SUN` and `YUG`.
- `lyrics/<ISO3>/songs/<run>/songs.parquet`, the folders named in the release manifest: `song_name` and `artist_name` only. The lyrics column is never read.
- `resources/topics.toml` and `docs/standards/topics.md`: topic labels, definitions and families (`topics-v3.0`).
- A Natural Earth 1:110m shapefile (public domain): country outlines.

## `countries.json`

```json
{
  "release": "20261220", "generated": "2026-12-17", "topics_version": "topics-v3.0", "families_version": "topic-families-2026-09-15",
  "sample_size": 50, "per_artist": 2, "min_scored": 100,
  "buckets": [{ "id": "above75", "label": "Above 75", "min": 76, "max": 100 }, "..."],
  "families": [{ "id": "A", "label": "Romantic love, desire & conflict", "topics": ["T01", "..."] }],
  "topics": { "T01": { "label": "Romantic love & devotion", "definition": "..." } },
  "countries": {
    "BRA": { "name": "Brazil", "songs": 238544, "scored": 238487, "years": [1917, 2026], "map": true, "mean": [22.7, "..."] }
  }
}
```

- `songs`: eligible songs. `scored`: those with topic scores.
- `mean`: 38 averages in `T01`–`T38` order, one decimal. Each is the mean score of the country's scored songs. It is `null` when `scored` is below `min_scored`.
- `map`: true when the country has an outline in `map.json`. Small states and historical states don't.

## `map.json`

`{ "source": "...", "width": 982, "height": 432, "paths": { "BRA": "M…Z" } }`: SVG path data per ISO3 code, in Equal Earth projection, with Antarctica left out. Coordinates are rounded to 0.1 of a unit.

## `samples/<ISO3>.json`

```json
{ "iso3": "BRA",
  "songs": [["Title", "Artist", 1982], ["Title", "Artist", null]],
  "topics": { "T36": { "n": [10816, 5977, 7067, 160259], "s": [[[0, 91], [1, 88]], [], [], []] } } }
```

- `songs`: the song name, artist name and year (or `null`) of every sampled song. No lyrics, ids or links.
- `topics[T].n`: how many of the country's titled, scored songs fall in each bucket, in `buckets` order.
- `topics[T].s`: per bucket, up to `sample_size` pairs of an index into `songs` and the song's score on `T`.
- A country gets a file only if it has scored songs with titles. Rows whose title or artist contains a replacement character (garbled in the source) are left out.

## Sampling

Each country, topic and bucket gets its own draw:
- **Seeded.** The random generator is seeded with the SHA-256 of `release|ISO3|topic|bucket`, so the same release gives the same samples.
- **Spread across decades.** Songs are taken round-robin across decades (songs with no year form their own group).
- **At most two songs per artist.** The cap is relaxed only when the bucket has too few songs otherwise.
- **No repeats.** The same title by the same artist never appears twice in one bucket.

## Size

About 26 MB in all, or about 9 MB gzipped as GitHub Pages serves it. The largest sample file is under 500 KB. The page loads `countries.json` (about 55 KB) and `map.json` (about 115 KB) up front, and one sample file per country that a visitor opens.
