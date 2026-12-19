#!/usr/bin/env python3
"""Fetch the AV Activism 101 source material into source/.

Re-runnable: skips files that already exist unless --force is given.

  python3 scripts/fetch_sources.py            # everything
  python3 scripts/fetch_sources.py --only site
  python3 scripts/fetch_sources.py --only videos
  python3 scripts/fetch_sources.py --only channel
  python3 scripts/fetch_sources.py --only footage [--footage all]   # GBs, gitignored

Needs: curl, pdftotext, pdftoppm (poppler-utils), yt-dlp (set YTDLP=... or on PATH).
YouTube must be reachable from the machine running this (it is on zen).
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "source"
AV = SRC / "av-activism101"
VIDEOS = SRC / "videos"
SITE = "https://cubeoftruth.com"
CHANNEL = "https://www.youtube.com/channel/UC7ajaARFH8ASLoh5gffmEkg"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
YTDLP = os.environ.get("YTDLP") or shutil.which("yt-dlp") or str(Path.home() / ".venvs/ytt/bin/yt-dlp")


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def curl(url, dest: Path, force=False):
    if dest.exists() and dest.stat().st_size > 0 and not force:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    run(["curl", "-sSfL", "-A", UA, "-o", str(dest), url])
    print(f"  got {dest.relative_to(ROOT)}")


def site_url(path):
    return SITE + urllib.parse.quote(path)


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60]


def page_data():
    return json.loads((AV / "page-data.json").read_text())


# ---------------------------------------------------------------- site assets
def fetch_site(force=False):
    d = page_data()["sections"]
    p, q = d["protocols"], d["protocolQuickRef"]
    files = {
        "protocol/av-outreach-protocol-2026-12-25.pdf": p["outreachProtocolUrl"],
        "slides/av-masterclass-presentation-2026-02-17.pdf": p["slidesUrl"],
        "flowcharts/short-nonvegan-flowchart-2026-11-07.png": q["outreachProtocolImageUrl"],
        "flowcharts/short-vegan-flowchart-2026-11-07.png": q["volunteerProtocolImageUrl"],
        "flowcharts/interview-flowchart-2026-11-15.png": q["interviewFlowchartImageUrl"],
    }
    for i, pr in enumerate(d["corePrinciples"]["principles"], 1):
        files[f"core-principles/{i:02d}.png"] = pr["imageUrl"]
    for rel, path in files.items():
        curl(site_url(path), AV / rel, force)

    # PDFs -> text (layout kept) + one PNG per page for reading the visuals
    for pdf in [AV / "protocol/av-outreach-protocol-2026-12-25.pdf",
                AV / "slides/av-masterclass-presentation-2026-02-17.pdf"]:
        txt = pdf.with_suffix(".txt")
        if force or not txt.exists():
            run(["pdftotext", "-layout", str(pdf), str(txt)])
        pages = pdf.parent / "pages"
        if force or not pages.exists():
            pages.mkdir(exist_ok=True)
            run(["pdftoppm", "-png", "-r", "110", str(pdf), str(pages / "page")])
        pages_md = pdf.with_suffix(".pages.md")
        if force or not pages_md.exists():
            imgs = sorted(pages.glob("page-*.png"))
            parts = [f"# {pdf.name}: text by page\n\nRaw `pdftotext` output per page, next to the page image. "
                     "Columns can come out in reading order or interleaved; check the image when in doubt.\n"]
            for n, img in enumerate(imgs, 1):
                t = subprocess.run(["pdftotext", "-f", str(n), "-l", str(n), str(pdf), "-"],
                                   capture_output=True, text=True).stdout
                t = re.sub(r"\n{3,}", "\n\n", t.replace("\f", "")).strip()
                parts.append(f"## Page {n}\n\n![page {n}](pages/{img.name})\n\n```text\n{t}\n```\n")
            pages_md.write_text("\n".join(parts))
        print(f"  text+pages {pdf.relative_to(ROOT)}")


# ---------------------------------------------------------------- videos
def video_list():
    d = page_data()["sections"]
    vids = [
        ("00a", "masterclass", d["masterclass"]["title"], d["masterclass"]["videoUrl"]),
        ("00b", "briefing", d["volunteerBriefing"]["title"], d["volunteerBriefing"]["videoUrl"]),
    ]
    for i, v in enumerate(d["outreachExamples"]["videos"], 1):
        vids.append((f"{i:02d}", "example", v["title"], v["videoUrl"]))
    return vids


def fmt_ts(ms):
    s = int(ms // 1000)
    h, m, s = s // 3600, (s % 3600) // 60, s % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m:02d}:{s:02d}"


def json3_to_text(path: Path, para_secs=30):
    """Return (plain_text, timestamped_markdown_body) from a YouTube json3 caption file.

    Paragraphs start every ~para_secs. YouTube marks a change of speaker with '>>';
    each one starts a new line ("> " prefix in the markdown) so turns are easier to follow.
    """
    data = json.loads(path.read_text())
    pieces = []  # (start_ms, text)
    for ev in data.get("events", []):
        segs = ev.get("segs")
        if not segs:
            continue
        # Whitespace-only events are the line breaks between caption lines: keep them as a space.
        pieces.append((ev.get("tStartMs", 0), "".join(s.get("utf8", "") for s in segs).replace("\n", " ")))

    def clean(t):
        t = re.sub(r"[ \t]+", " ", t)
        t = re.sub(r"\s*>>\s*", "\n> ", t)
        return "\n".join(l.strip() for l in t.strip().splitlines() if l.strip() not in ("", ">"))

    paras, cur, cur_start = [], [], None
    for t0, text in pieces:
        if cur_start is None and text.strip():
            cur_start = t0
        if cur_start is not None and t0 - cur_start >= para_secs * 1000 and "".join(cur).strip():
            paras.append((cur_start, clean("".join(cur))))
            cur, cur_start = [], (t0 if text.strip() else None)
        cur.append(text)
    if "".join(cur).strip():
        paras.append((cur_start or 0, clean("".join(cur))))
    plain = re.sub(r"\s+", " ", "".join(t for _, t in pieces)).strip()
    md = "\n\n".join(f"**[{fmt_ts(t)}]** {p}" for t, p in paras if p)
    return plain, md


# Links on the AV page that are dead on YouTube -> a verified re-upload of the same video.
REPLACEMENTS = {
    # "MMA Athlete Goes Vegan After Rigorous Outreach" was removed; re-uploaded as
    # "MMA Athlete Lives Vegan After Rigorous Outreach" (AV x Paul Bashir collab), found 2026-12-19.
    "J91xbXT6XFQ": "v_ibq2BZhl4",
}


def fetch_video(num, kind, title, url, force=False):
    vid = url.rstrip("/").split("/")[-1]
    vid = REPLACEMENTS.get(vid, vid)
    out = VIDEOS / f"{num}-{slug(title)}"
    out.mkdir(parents=True, exist_ok=True)
    meta_p = out / "metadata.json"
    if force or not meta_p.exists():
        r = subprocess.run([YTDLP, "--quiet", "--no-warnings", "--js-runtimes", "node", "--skip-download",
                            "--dump-single-json", f"https://www.youtube.com/watch?v={vid}"],
                           capture_output=True, text=True)
        if r.returncode != 0 or not r.stdout.strip() or r.stdout.strip() == "null":
            err = (r.stderr.strip().splitlines() or ["unknown error"])[-1]
            meta = {"id": vid, "title": title, "webpage_url": f"https://www.youtube.com/watch?v={vid}",
                    "unavailable": err, "av_page": {"section": kind, "number": num, "title_on_page": title}}
            meta_p.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
            (out / "transcript.md").write_text(
                f"# {title}\n\n- URL: {meta['webpage_url']}\n- AV page section: {kind} #{num}\n\n"
                f"**Not available on YouTube when fetched:** `{err}`\n\n"
                "If you find another copy (e.g. AV's Instagram or Facebook), add its transcript here.\n")
            print(f"  !! {num} {title}: {err}")
            return meta
        full = json.loads(r.stdout)
        keep = ["id", "title", "fulltitle", "channel", "channel_id", "uploader", "upload_date",
                "duration", "duration_string", "view_count", "like_count", "description",
                "chapters", "tags", "categories", "webpage_url", "language"]
        meta = {k: full.get(k) for k in keep}
        meta["caption_tracks"] = {"manual": sorted((full.get("subtitles") or {}).keys()),
                                  "auto_en": sorted(k for k in (full.get("automatic_captions") or {}) if k.startswith("en"))}
        meta["av_page"] = {"section": kind, "number": num, "title_on_page": title}
        meta_p.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
    meta = json.loads(meta_p.read_text())
    if meta.get("unavailable"):
        return meta

    cap = out / "captions.en.json3"
    if force or not cap.exists():
        tmp = out / "_tmp"
        tmp.mkdir(exist_ok=True)
        source = None
        # Manual English subs first (human-made), then the original-language auto track.
        attempts = [("manual", ["--write-subs"], "en.*,en"),
                    ("auto", ["--write-auto-subs"], "en-orig"),
                    ("auto", ["--write-auto-subs"], "en.*,en")]
        for label, flag, langs in attempts:
            subprocess.run([YTDLP, "--quiet", "--no-warnings", "--js-runtimes", "node", "--skip-download",
                            *flag, "--sub-langs", langs, "--sub-format", "json3",
                            "-o", str(tmp / "%(id)s.%(ext)s"), f"https://www.youtube.com/watch?v={vid}"],
                           capture_output=True, text=True)
            got = sorted(tmp.glob("*.json3"))
            if got:
                shutil.move(str(got[0]), cap)
                source = f"{label}:{got[0].name.split('.')[-2]}"
                break
        shutil.rmtree(tmp, ignore_errors=True)
        meta["caption_source"] = source
        meta_p.write_text(json.dumps(meta, indent=2, ensure_ascii=False))
        if not source:
            print(f"  !! no captions for {vid} {title}")
            return meta

    plain, md = json3_to_text(cap)
    (out / "transcript.txt").write_text(plain + "\n")
    chapters = ""
    if meta.get("chapters"):
        chapters = "\n## Chapters\n\n" + "\n".join(
            f"- {fmt_ts(c['start_time']*1000)} {c['title']}" for c in meta["chapters"]) + "\n"
    header = (f"# {meta['title']}\n\n"
              f"- URL: {meta['webpage_url']}\n- Channel: {meta.get('channel')}\n"
              f"- Uploaded: {meta.get('upload_date')}\n- Duration: {meta.get('duration_string')}\n"
              f"- AV page section: {kind} #{num}\n"
              f"- Captions: {meta.get('caption_source')} (YouTube captions; auto captions have no speaker labels "
              f"and contain recognition errors)\n- Words: {len(plain.split())}\n{chapters}\n"
              f"## Description\n\n{(meta.get('description') or '').strip()}\n\n## Transcript\n\n")
    (out / "transcript.md").write_text(header + md + "\n")
    print(f"  {num} {title}: {len(plain.split())} words ({meta.get('caption_source')})")
    return meta


def fetch_videos(force=False):
    rows = []
    for num, kind, title, url in video_list():
        meta = fetch_video(num, kind, title, url, force)
        rows.append({"number": num, "section": kind, "title": title, "url": meta.get("webpage_url") or url,
                     "url_on_av_page": url,
                     "dir": f"{num}-{slug(title)}", "upload_date": meta.get("upload_date"),
                     "duration": meta.get("duration_string"),
                     "caption_source": "UNAVAILABLE" if meta.get("unavailable") else meta.get("caption_source")})
    (VIDEOS / "index.json").write_text(json.dumps(rows, indent=2, ensure_ascii=False))
    lines = ["# Videos linked from Activism 101", "",
             "| # | Section | Title | Duration | Uploaded | Captions | Folder |", "|---|---|---|---|---|---|---|"]
    for r in rows:
        lines.append(f"| {r['number']} | {r['section']} | [{r['title']}]({r['url']}) | {r['duration']} | "
                     f"{r['upload_date']} | {r['caption_source']} | [{r['dir']}]({r['dir']}/transcript.md) |")
    (VIDEOS / "README.md").write_text("\n".join(lines) + "\n")


# ---------------------------------------------------------------- channel catalog
def fetch_channel(force=False):
    out = SRC / "channel-catalog.json"
    if out.exists() and not force:
        return
    rows = []
    for tab in ["videos", "shorts", "streams"]:
        r = subprocess.run([YTDLP, "--quiet", "--no-warnings", "--js-runtimes", "node", "--flat-playlist",
                            "--dump-single-json", f"{CHANNEL}/{tab}"], capture_output=True, text=True)
        if r.returncode != 0 or not r.stdout.strip():
            continue
        for e in json.loads(r.stdout).get("entries") or []:
            rows.append({"tab": tab, "id": e.get("id"), "title": e.get("title"),
                         "duration": e.get("duration"), "views": e.get("view_count"),
                         "url": f"https://www.youtube.com/watch?v={e.get('id')}"})
    out.write_text(json.dumps(rows, indent=2, ensure_ascii=False))
    lines = [f"# AV YouTube channel catalog ({len(rows)} items)", "",
             f"Source: {CHANNEL} (fetched by scripts/fetch_sources.py). Titles only, not transcribed.",
             "Transcribe any of these with: `python3 scripts/fetch_sources.py --video <id>`.", "",
             "| Tab | Title | Duration (s) | Views |", "|---|---|---|---|"]
    for r in rows:
        t = (r["title"] or "").replace("|", "/")
        lines.append(f"| {r['tab']} | [{t}]({r['url']}) | {r['duration'] or ''} | {r['views'] or ''} |")
    (SRC / "channel-catalog.md").write_text("\n".join(lines) + "\n")
    print(f"  channel catalog: {len(rows)} items")


# ---------------------------------------------------------------- cube footage
# AV's official Cube of Truth footage (public Google Drive folder linked from Activism 101).
# Graphic and large (GBs): downloaded to media/footage/ which is gitignored, never committed.
FOOTAGE_FOLDER = "https://drive.google.com/drive/folders/1rFPC-OMn-GLbJxFCFtPRZP7-jTPttsjs"
FOOTAGE = [
    # (drive id, filename, group, core?)
    ("1K1YcyccU0D2_3HzaS18r2jAzi0GzHPBM", "Cube of Truth Footage - Text.mp4", "english-text", True),
    ("1mEMLHq34-MvJ3M6I07ioRM0Vcbma8z_0", "AV Dairy - Text.mp4", "english-text", False),
    ("1YkRd0ZDZ3L159vd_UHGHfIhfTb5XLECt", "AV Eggs - Text.mp4", "english-text", False),
    ("1CgA5XZp9eGfp3Ok1c16vUT5uijn1df4N", "AV Meat.mp4", "english-text", False),
    ("1z0BmuzcIxESuNCaiV463xWbzaegDmSy3", "Cube of Truth Footage.mp4", "no-text", False),
    ("1ppWV8bVIcPZIfBVbesaU_qsvGzcMT7jm", "Dairy - No text.mp4", "no-text", False),
    ("1nDf22UKKI5zd3q7lHyKH89oE7jBu4Uy5", "Eggs - No text.mp4", "no-text", False),
    ("1NCKUDVOf53TZIahlp3lVRjR9-snw9nmH", "Meat - No text.mp4", "no-text", False),
    ("1-VfLAHGRQIfcSHcjB31vd5XeTobZvycj", "No Blood - Supercut.mov", "non-graphic", True),
    ("1iI3HYFkZ6U_bCFRnA3VeNpM0qo55TyFz", "No Blood - Dairy.mov", "non-graphic", False),
    ("1Gur9OuwraYk2jeR4iZMvwgKjFQiqnh5x", "No Blood - Eggs.mp4", "non-graphic", False),
    ("1qXG4GPf9_1HvWGwLhxmyXjIFu9Vrd-0t", "No Blood - Meat.mov", "non-graphic", False),
    ("1z6ATZl7dEwom6tbuYegww3bHbwH1mDrR", "Dutch Cube of Truth Footage.mp4", "other-languages", False),
    ("1O8L_qptiD30Ud1uKhVxvTtV4MZ3ltmf8", "French Cube of Truth Footage.mp4", "other-languages", False),
    ("1Z56qBAv5Mk2WOxWaHbq9nYckrQohByax", "German Cube of Truth Footage.mp4", "other-languages", False),
    ("1AdiXbxuRNuJGtqsMNYWZ2FfYRinBGQCK", "Italian Cube of Truth Footage.mp4", "other-languages", False),
    ("1S1OzeT96Q47qgniKMNCa8l_U7D_41zNn", "Portuguese Cube of Truth of Truth footage.mp4", "other-languages", False),
    ("1wDeAN6HmHv0vaFNEVpxahqqAk5Vb-Nsh", "Spanish Cube of Truth Footage.mp4", "other-languages", False),
    ("1GhyluAjvq8hAzkLBHsfZmZ7hnqn4BNTH", "Ukraine Cube of Truth Footage.mp4", "other-languages", False),
]


def fetch_footage(which="core", force=False):
    media = ROOT / "media/footage"
    media.mkdir(parents=True, exist_ok=True)
    rows = []
    for did, name, group, core in FOOTAGE:
        dest = media / group / name
        want = which == "all" or (which == "core" and core) or which == group
        if want and (force or not dest.exists()):
            dest.parent.mkdir(parents=True, exist_ok=True)
            print(f"  downloading {group}/{name} ...")
            run(["curl", "-sSfL", "-A", UA, "-o", str(dest),
                 f"https://drive.usercontent.google.com/download?id={did}&export=download&confirm=t"])
        info = {"drive_id": did, "file": name, "group": group, "core": core,
                "drive_url": f"https://drive.google.com/file/d/{did}/view",
                "local_path": str(dest.relative_to(ROOT)) if dest.exists() else None}
        if dest.exists() and shutil.which("ffprobe"):
            r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=codec_name,width,height",
                                "-of", "json", str(dest)], capture_output=True, text=True)
            try:
                pj = json.loads(r.stdout)
                v = next((s for s in pj.get("streams", []) if s.get("width")), {})
                info.update(duration_s=round(float(pj["format"]["duration"])), size_bytes=int(pj["format"]["size"]),
                            video=f"{v.get('codec_name')} {v.get('width')}x{v.get('height')}")
            except Exception:
                pass
        rows.append(info)
    out = SRC / "footage"
    out.mkdir(exist_ok=True)
    (out / "manifest.json").write_text(json.dumps({"folder": FOOTAGE_FOLDER, "files": rows}, indent=2))
    print(f"  footage manifest: {sum(1 for r in rows if r['local_path'])}/{len(rows)} downloaded")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["site", "videos", "channel", "footage"])
    ap.add_argument("--footage", default="core",
                    help="core (main English reel + non-graphic supercut) | all | english-text | no-text | non-graphic | other-languages")
    ap.add_argument("--video", help="fetch one extra YouTube id into source/videos/extra-<title>")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    if a.video:
        fetch_video("extra", "extra", a.video, f"https://youtu.be/{a.video}", a.force)
        return
    if a.only in (None, "site"):
        print("site assets"); fetch_site(a.force)
    if a.only in (None, "videos"):
        print("videos"); fetch_videos(a.force)
    if a.only in (None, "channel"):
        print("channel"); fetch_channel(a.force)
    if a.only in (None, "footage"):
        print("footage"); fetch_footage(a.footage, a.force)


if __name__ == "__main__":
    sys.exit(main())
