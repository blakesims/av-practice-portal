# AV Practice Portal (AVPP): agent handover

A free, open-source voice practice partner for Anonymous for the Voiceless (AV) street outreach. A volunteer connects our MCP server to their own Claude or ChatGPT. The AI then plays a member of the public at a Cube of Truth while the volunteer runs AV's flowchart, and coaches them afterwards. The full spec is [`docs/prd.md`](docs/prd.md) (PRD v0.1, 19 Dec 2026). Read it first.

## Status and the one rule

**Setup is done: source material is collected and structured. Nothing is built yet.**

**Do not start building (PRD milestones M0+) until Blake has reviewed and approved a mockup of the practice page.** Mockups are in [`mockups/`](mockups/). Iterate on those first.

## Changes since PRD v0.1 (from Blake, 19 Dec 2026)

These override the PRD where they conflict.

1. **Name.** The product is the **AV Practice Portal (AVPP)**. The PRD's "web companion" is the portal.
2. **Practice flow.** The volunteer tells Claude/ChatGPT they want to use the connector. The AI helps them set it up, then gives them a **link to their AVPP practice page**. They practise with two tabs open:
   - **Tab 1, AVPP practice page:** optionally shows the flowchart, optionally plays the **real Cube of Truth footage** (as it would be playing on the screens at a cube, for realism), and possibly session info.
   - **Tab 2, their AI chat** (voice or text), connected to our MCP server, where the roleplay actually happens.
   The volunteer starts the session whenever they want.
3. **Cube footage is a first-class feature.** AV's official footage is listed in [`source/footage/manifest.json`](source/footage/manifest.json). The main English reel and the non-graphic supercut are downloaded on zen in `media/footage/` (gitignored). Before serving, transcode to a web size (for example `ffmpeg -i in.mp4 -vf scale=-2:720 -c:v libx264 -crf 28 -preset slow -an -movflags +faststart out.mp4`; the screens are silent, so drop audio unless AV says otherwise). Alternative with zero bandwidth: embed the public Drive file (`https://drive.google.com/file/d/<id>/preview`). Weigh this against hosting cost (PRD §12: under ~US$10/month). Offer the non-graphic cut as a gentler option.
4. **Meditations** are optional extra links only ([`source/resources.md`](source/resources.md)), not part of the core product.
5. **Hosting:** Blake's server `zen` (repo at `~/repos/personal/av-practice-portal`), not a separate VPS for now. Use the `ports` CLI (`ports status`, then `ports add`) before taking a port.

## What's in `source/`

| Path | What | Notes |
|---|---|---|
| `source/av-activism101/flowcharts/flowcharts.yaml` | **All three AV flowcharts, structured.** Per step: question, principle, principle text, guidance, follow-ups. Also how-to-use rules, set lines, core principles, control points, language rules, and a version-differences list | Verbatim AV wording. Build `content/flowchart/flowchart.yaml` (PRD §5.1) from this |
| `source/av-activism101/flowcharts/README.md` | Human-readable version with Mermaid diagrams and a version comparison | |
| `source/av-activism101/protocol/` | Outreach Protocol PDF (last updated 3 Dec 2026), `.txt` layout extract, `.pages.md` text per page, page PNGs | **Authoritative** flowchart source |
| `source/av-activism101/slides/` | Masterclass presentation (Feb 2026), same formats, 61 pages | Do's and don'ts, language rules, older flowchart |
| `source/av-activism101/core-principles/` | 9 principle slides + text | |
| `source/av-activism101/page-data.json` | Structured data behind the Activism 101 page | Every link, title, video id |
| `source/videos/` | 17 videos: Masterclass (51 min), Volunteer Briefing, 15 real outreach examples. Each has `transcript.md` (timestamped, chapters, description), `transcript.txt`, raw `captions.en.json3`, `metadata.json` | YouTube captions. `>` marks a speaker change where YouTube detected one. No speaker names |
| `source/channel-catalog.md` | Titles and links of all 301 videos on AV's YouTube channel | More example conversations if needed |
| `source/footage/manifest.json` | Every official footage file (Drive id, group, size, duration) | |
| `source/resources.md` | Every other link from the page | |

Refresh or extend: `python3 scripts/fetch_sources.py [--only site|videos|channel|footage] [--video <youtube-id>]`. YouTube only works from zen (it's blocked on Blake's Mac).

## Findings the builder must know

- **Three versions of the non-vegan flowchart are in circulation.** The protocol PDF (Dec 2026, 13 steps) is authoritative. The PNG (Nov 2026) swaps steps 9 and 10. The Masterclass slides and video (Feb 2026) use an older 10-step order. The PRD §5.1 "observed sequence" also has 9/10 swapped relative to the authoritative version.
- **The example videos predate the current protocol.** Use them for tone, objections, pacing and real public reactions, not for step order.
- **AV language rules** (slides, Do's and Don'ts): never say "meat-eater", "omnivore", "carnivore", "carnism", "vegan journey", "baby steps", "plant based", or "it" for an animal. Say "you are responsible for this", not "you are contributing to this". The PRD's sample character YAML uses "Omnivore". That's fine as hidden character data, but the coach and outreacher role must not use these terms, and they belong in the coaching rubric.
- **AV's own walk-away rule:** after 3 objections with no real listening, move on (control point "Who you say it to"). This should anchor PRD C12 and Walk-away mode.
- **Health and environment:** AV says not to raise them, and to engage only if the person raises a genuine concern, with a set line (see `language_rules` in `flowcharts.yaml`). This fits the PRD's C9.
- **Video 07** ("MMA Athlete...") is dead on the AV page's link. The script uses the re-upload `v_ibq2BZhl4` instead.

## Suggested first tasks after mockup approval

1. **Eval set (PRD §12):** speaker-label the 15 example transcripts (outreacher vs. public), tag which flowchart step each outreacher turn hits, and note the objections. That gives real conversations to test the debrief's step detection against.
2. Build `content/` (PRD §5) from `source/`: flowchart from `flowcharts.yaml`, rubric C1–C13 plus AV's language rules, and characters seeded from the objections heard in the examples.
3. Then M0 (PRD §10): a minimal MCP `start_session` and a voice test on Claude and ChatGPT.

## Open questions (also PRD §11)

- Licence for code vs. AV content (needs Paul). Until it's decided there's no LICENSE file.
- Volunteer-support and cube-safety links: Activism 101 has neither (PRD §8 wants both).
- Footage: should we host a transcoded copy, or embed from Drive? And does AV want the footage shown on a public site at all, or behind the practice page only?
