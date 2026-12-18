"""Export the Songs atlas data from a research-songs analysis release.

Reads, and never writes, the research-songs data folder and repository:
  <data>/analysis/<release>/songs.parquet          scores, years and ids of the eligible songs
  <data>/analysis/<release>/country_year.parquet   country names
  <data>/lyrics/<ISO3>/songs/<run>/songs.parquet    song and artist names only; the lyrics column is never read
  <repo>/resources/topics.toml                      topic labels and definitions
  <repo>/docs/standards/topics.md                   topic families and their display order
  a Natural Earth low-resolution shapefile          country outlines (public domain)

Writes data/songs-atlas/: countries.json, map.json and samples/<ISO3>.json (contract: docs/data/songs-atlas.md).

This is a one-off export run by hand, not a build step: the site only reads the committed JSON.
Unlike the other scripts it needs duckdb, pandas and numpy.

Usage:
  python scripts/export_songs_atlas.py --data <research-songs-data> --repo <research-songs> \
      --shapes <naturalearth_lowres.shp> [--release YYYYMMDD]
"""
import argparse
import hashlib
import json
import math
import re
import shutil
import struct
import tomllib
from datetime import date
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parent.parent / "data" / "songs-atlas"
TOPICS = [f"T{i:02d}" for i in range(1, 39)]
# Gabriel's buckets; scores are integers from 0 to 100, and the gaps (31-39, 61-75) are on purpose.
BUCKETS = [("above75", "Above 75", 76, 100), ("40to60", "40 to 60", 40, 60), ("20to30", "20 to 30", 20, 30), ("below20", "Below 20", 0, 19)]
SAMPLE = 50          # songs per country, topic and bucket, at most
PER_ARTIST = 2       # at most this many songs of one artist in a bucket, unless the bucket runs short
MIN_SCORED = 100     # a country's topic averages are shown only with at least this many scored songs
NAMES = {  # names the release leaves empty
    "AIA": "Anguilla", "JEY": "Jersey", "CSK": "Czechoslovakia", "ESH": "Western Sahara", "REU": "Réunion",
    "GUF": "French Guiana", "GLP": "Guadeloupe", "YUG": "Yugoslavia", "SUN": "Soviet Union", "GGY": "Guernsey",
    "MTQ": "Martinique", "MYT": "Mayotte", "DDR": "East Germany",
}
MAP_CODES = {"Kosovo": "XKX"}  # Natural Earth low-res marks Kosovo -99


def topics(repo):
    t = tomllib.loads((repo / "resources" / "topics.toml").read_text(encoding="utf-8"))
    info = {x["id"]: {"label": x["label"], "definition": x["definition"]} for x in t["topic"]}
    md = (repo / "docs" / "standards" / "topics.md").read_text(encoding="utf-8")
    fam_version = re.search(r"family map has version `([^`]+)`", md)
    families = []
    for line in md.splitlines():
        if m := re.match(r"## Family ([A-Z]): (.+)", line):
            families.append({"id": m.group(1), "label": m.group(2).strip(), "topics": []})
        elif (m := re.match(r"\| (T\d\d) \|", line)) and families:
            families[-1]["topics"].append(m.group(1))
    assert sorted(t for f in families for t in f["topics"]) == TOPICS, "family map does not cover T01-T38"
    return t["version"], fam_version.group(1) if fam_version else None, info, families


# ---------- map: a tiny shapefile reader and the Equal Earth projection ----------
def read_shapes(shp):
    dbf = shp.with_suffix(".dbf").read_bytes()
    n, hlen, rlen = struct.unpack("<IHH", dbf[4:12])
    fields, o = [], 32
    while dbf[o] != 0x0D:
        fields.append((dbf[o:o + 11].split(b"\0")[0].decode(), dbf[o + 16])); o += 32
    recs = []
    for i in range(n):
        r, pos, d = dbf[hlen + i * rlen + 1: hlen + (i + 1) * rlen], 0, {}
        for f, ln in fields:
            d[f] = r[pos:pos + ln].decode("utf-8", "replace").strip(); pos += ln
        recs.append(d)
    b, o, shapes = shp.read_bytes(), 100, []
    while o < len(b):
        clen = struct.unpack(">i", b[o + 4:o + 8])[0] * 2
        c = b[o + 8:o + 8 + clen]; o += 8 + clen
        if struct.unpack("<i", c[:4])[0] != 5:  # polygon
            shapes.append([]); continue
        nparts, npts = struct.unpack("<2i", c[36:44])
        parts = list(struct.unpack(f"<{nparts}i", c[44:44 + 4 * nparts])) + [npts]
        pts = struct.unpack(f"<{2 * npts}d", c[44 + 4 * nparts:44 + 4 * nparts + 16 * npts])
        shapes.append([[(pts[2 * k], pts[2 * k + 1]) for k in range(parts[j], parts[j + 1])] for j in range(nparts)])
    assert len(shapes) == len(recs)
    return recs, shapes


def equal_earth(lon, lat):
    a1, a2, a3, a4, m = 1.340264, -0.081106, 0.000893, 0.003796, math.sqrt(3) / 2
    th = math.asin(m * math.sin(math.radians(lat)))
    t2, t6 = th * th, th ** 6
    x = 2 * math.sqrt(3) * math.radians(lon) * math.cos(th) / (3 * (a1 + 3 * a2 * t2 + t6 * (7 * a3 + 9 * a4 * t2)))
    return x, th * (a1 + a2 * t2 + t6 * (a3 + a4 * t2))


def build_map(shp):
    recs, shapes = read_shapes(shp)
    s, rings = 1000 / (2 * 2.7064), {}
    for rec, polys in zip(recs, shapes):
        if rec["continent"] == "Antarctica" or not polys:
            continue
        iso = MAP_CODES.get(rec["name"], rec["iso_a3"])
        if iso == "-99":
            continue
        rings[iso] = [[(500 + x * s, -y * s) for x, y in (equal_earth(lo, la) for lo, la in ring)] for ring in polys]
    xs = [p[0] for r in rings.values() for ring in r for p in ring]
    ys = [p[1] for r in rings.values() for ring in r for p in ring]
    x0, y0 = math.floor(min(xs)), math.floor(min(ys))
    paths = {}
    for iso, rs in rings.items():
        d = []
        for ring in rs:
            pts, last = [], None
            for x, y in ring:
                p = (round(x - x0, 1), round(y - y0, 1))
                if p != last:
                    pts.append(p); last = p
            if len(pts) >= 3:
                d.append("M" + "L".join(f"{x:g},{y:g}" for x, y in pts) + "Z")
        paths[iso] = "".join(d)
    return {"source": "Natural Earth 1:110m (public domain), Equal Earth projection",
            "width": math.ceil(max(xs)) - x0, "height": math.ceil(max(ys)) - y0, "paths": paths}


# ---------- sampling ----------
def rng_for(*parts):
    return np.random.default_rng(int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:16], 16))


def sample_bucket(df, idx, rng):
    """Up to SAMPLE songs from idx: seeded, spread evenly across decades, at most PER_ARTIST per artist."""
    if len(idx) == 0:
        return []
    idx = rng.permutation(idx)
    dec = df["decade"].to_numpy()[idx]
    rank = pd.Series(dec).groupby(dec).cumcount().to_numpy()  # position of each song within its decade
    order = idx[np.lexsort((rng.random(len(idx)), rank))]       # round robin over decades, random decade order
    artists, keys = df["artist_key"].to_numpy(), df["song_key"].to_numpy()
    picked, per_artist, seen = [], {}, set()
    for cap in (PER_ARTIST, SAMPLE):  # relax the artist cap only if the bucket runs short
        for i in order:
            if len(picked) == SAMPLE:
                break
            if keys[i] in seen or per_artist.get(artists[i], 0) >= cap:
                continue
            picked.append(i); seen.add(keys[i]); per_artist[artists[i]] = per_artist.get(artists[i], 0) + 1
        if len(picked) == SAMPLE:
            break
    return picked


def clean(text):
    return re.sub(r"\s+", " ", str(text)).strip()[:140] if text is not None else ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--repo", type=Path, required=True)
    ap.add_argument("--shapes", type=Path, required=True)
    ap.add_argument("--release")
    a = ap.parse_args()
    release = a.release or sorted(p.name for p in (a.data / "analysis").iterdir() if p.is_dir())[-1]
    rel = a.data / "analysis" / release
    manifest = json.loads((rel / "_MANIFEST.json").read_text(encoding="utf-8"))
    lyrics_dirs = {p.split("/")[1]: a.data / p for p in manifest["inputs"] if re.match(r"lyrics/[A-Z]{3}/songs/", p)}

    tv, fv, tinfo, families = topics(a.repo)
    con = duckdb.connect()
    songs_pq = (rel / "songs.parquet").as_posix()
    names = dict(con.execute(f"select country_iso3, max(country_name) from read_parquet('{(rel / 'country_year.parquet').as_posix()}') group by 1").fetchall())
    stats = con.execute(f"""select country_iso3, count(*), sum(scored::int), min(year), max(year),
        {", ".join(f"avg({t})" for t in TOPICS)} from read_parquet('{songs_pq}') group by 1 order by 1""").fetchall()

    the_map = build_map(a.shapes)
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "samples").mkdir(parents=True)
    (OUT / "map.json").write_text(json.dumps(the_map, separators=(",", ":")), encoding="utf-8")

    countries, total_refs = {}, 0
    for row in stats:
        iso, n, scored, y0, y1, means = row[0], row[1], row[2] or 0, row[3], row[4], row[5:]
        countries[iso] = {"name": names.get(iso) or NAMES.get(iso) or iso, "songs": n, "scored": scored,
                          "years": [y0, y1] if y0 else None, "map": iso in the_map["paths"],
                          "mean": [round(m, 1) for m in means] if scored >= MIN_SCORED else None}
        if not scored or iso not in lyrics_dirs:
            continue
        df = con.execute(f"""select s.year, l.song_name, l.artist_name, {", ".join("s." + t for t in TOPICS)}
            from read_parquet('{songs_pq}') s
            join read_parquet('{(lyrics_dirs[iso] / "songs.parquet").as_posix()}') l using (song_id)
            where s.country_iso3 = ? and s.scored and l.song_name is not null and trim(l.song_name) <> ''""", [iso]).df()
        if df.empty:
            continue
        df["song_name"], df["artist_name"] = df["song_name"].map(clean), df["artist_name"].map(clean)
        df = df[~(df["song_name"].str.contains("�") | df["artist_name"].str.contains("�"))].reset_index(drop=True)  # garbled text in the source
        df["decade"] = df["year"].fillna(-1).astype(int) // 10
        df["artist_key"] = df["artist_name"].str.casefold()
        df["song_key"] = df["artist_key"] + "\u0001" + df["song_name"].str.casefold()
        used, out_topics = {}, {}
        for t in TOPICS:
            sc = df[t].to_numpy(dtype="float64", na_value=np.nan)
            ok = ~np.isnan(sc)
            counts, lists = [], []
            for bid, _, lo, hi in BUCKETS:
                idx = np.flatnonzero(ok & (sc >= lo) & (sc <= hi))
                counts.append(int(len(idx)))
                picked = sample_bucket(df, idx, rng_for(release, iso, t, bid))
                lists.append([[used.setdefault(int(i), len(used)), int(sc[i])] for i in picked])
            out_topics[t] = {"n": counts, "s": lists}
            total_refs += sum(len(x) for x in lists)
        rows = sorted(used.items(), key=lambda kv: kv[1])
        song_list = [[df.at[i, "song_name"], df.at[i, "artist_name"], None if pd.isna(df.at[i, "year"]) else int(df.at[i, "year"])] for i, _ in rows]
        (OUT / "samples" / f"{iso}.json").write_text(
            json.dumps({"iso3": iso, "songs": song_list, "topics": out_topics}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{iso}: {n} songs, {len(df)} with titles, {len(song_list)} sampled")

    meta = {"release": release, "generated": date.today().isoformat(), "topics_version": tv, "families_version": fv,
            "sample_size": SAMPLE, "per_artist": PER_ARTIST, "min_scored": MIN_SCORED,
            "buckets": [{"id": b, "label": l, "min": lo, "max": hi} for b, l, lo, hi in BUCKETS],
            "families": families, "topics": tinfo, "countries": countries}
    (OUT / "countries.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"done: {len(countries)} countries, {sum(1 for _ in (OUT / 'samples').iterdir())} sample files, {total_refs} sampled song slots")


if __name__ == "__main__":
    main()
