# Runbook: bring AVPP up to date with AV's latest training material

You are updating the AV Practice Portal (AVPP) in this repository after Anonymous for the Voiceless (AV)
published new material: a new Outreach Protocol (flowchart), new slides, a new Masterclass, or new
outreach example videos. `scripts/update-av-content.sh` started you on a fresh branch. It will run the
checks and commit after you finish, so **do not commit, push or switch branches.** Never touch `media/`.

Extra notes from the person who started this run (may be empty):

> {{EXTRA}}

## How the content fits together (read before changing anything)

- `source/` holds AV's own material. `source/av-activism101/flowcharts/flowcharts.yaml` is a **verbatim**
  transcription of AV's Outreach Protocol (questions, principles, guidance, how-to-use rules, set lines,
  core principles, control points, language rules). The app reads it directly; AV wording is never copied
  into `content/`.
- `source/derived/objections.yaml` (objection catalogue) and `source/derived/video-moments.yaml`
  (timestamped moments) are our catalogues derived from AV's material. Their header comments define the
  conventions (step ids, move vocabulary, citation format, quote checking). Follow them exactly. Both carry
  `protocol_date`: the protocol their step references follow.
- `content/` is our coaching layer: `flowchart/flowchart.yaml` joins coaching fields to AV's steps by a
  stable `id` and a `match` phrase; characters, drills, modes, rubric (C1–C13), facts and brief pieces.
  Characters, drills and results use step **ids**, so they survive AV renumbering steps.
- `app/` validates all of it: `cd app && npm run content:check` (schemas, cross-references, AV joins,
  every brief's size) and `npm run ci` (type check + content check + tests).
- Read `AGENTS.md`, `docs/prd.md` §5 and `source/README.md` first.

## Steps

1. **Find what's new.** Fetch https://cubeoftruth.com/en/activism101. The page's data lives in a Next.js
   JS chunk (see `_source` in `source/av-activism101/page-data.json`; the chunk name changes when the site
   is redeployed). Extract the current data and compare it with `page-data.json`: new or renamed protocol
   PDF, slides, videos, footage links. Update `page-data.json` (keep the same shape; update `_source`).
2. **Fetch.** `python3 scripts/fetch_sources.py --only site --force` (protocol, slides, flowchart images;
   small), then `python3 scripts/fetch_sources.py --only videos` (new transcripts; existing ones are kept).
   A one-off video: `python3 scripts/fetch_sources.py --video <youtube-id>`. Then `git status source/`.
   If nothing changed, say so and stop.
3. **New protocol / flowchart?** Re-transcribe `flowcharts.yaml` verbatim from the new protocol's text and
   page images (`source/av-activism101/protocol/`). Keep the file's structure; set `source.last_updated`;
   move the previous version's differences into `versions`. Then run `npm run content:check` in `app/`:
   - "AV step N has no coaching entry": add an entry to `content/flowchart/flowchart.yaml` (id, match,
     short, done_when, levers).
   - "entry X matches no step": AV reworded a question; fix the `match` phrase (or remove the entry if AV
     dropped the step, and fix every character/drill/objection that used that id).
   - "written for the protocol of …": steps were renumbered or changed. Re-map step numbers in
     `video-moments.yaml` (by meaning) and step ids in `objections.yaml` (`drill_setup`), then update both
     files' `protocol_date`.
   - Check `language_rules`, `set_lines` and control points for changes; the brief uses them directly.
4. **New Masterclass or example videos?** For each new transcript (`source/videos/*/transcript.md`):
   - Add moments to `video-moments.yaml` per its header (quote checked against `captions.en.json3`,
     timestamp minus 2 s, current step numbers by meaning, objection ids, principles, strength).
   - Update `objections.yaml`: new typical lines and evidence for existing objections; a new entry (with
     `label` and every field) when AV teaches a move for an objection the catalogue doesn't have; and
     `recommended_move` / `av_guidance` where AV's advice has changed. Keep citations. A new move name used in
     `recommended_move` must also be added to the file's `moves:` list (content:check fails otherwise).
5. **Check our coaching layer against AV's new advice.** Read `content/rubric/coaching-principles.yaml`,
   the characters and the hand-written drills. Where AV's new material contradicts them, fix clear factual
   or wording mismatches, but **do not silently change a principle's meaning or a character's design**:
   list each conflict in your report for Blake (and Paul) to decide.
6. **Verify.** `cd app && npm run ci` must pass. Also print one brief per kind and read it:
   `npm run brief -- coached 05-ray-farmer` and `npm run brief -- drill health_protein_general late`.
   Keep every brief under the size limit content:check enforces.

## Report (your final message)

Plain language, short:
- What AV changed (with file names / video titles).
- What you changed, file by file.
- **Needs a human decision**: conflicts with our rubric, characters or drills; anything for Paul.
- Anything you couldn't do or aren't sure of.
