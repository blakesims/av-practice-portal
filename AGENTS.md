# AV Practice Portal (AVPP): agent handover

A free, open-source voice practice partner for Anonymous for the Voiceless (AV) street outreach. A volunteer sets up a session on the AVPP practice page, then says a 4-digit code to their own Claude or ChatGPT, which is connected to our MCP server. The AI plays a member of the public at a Cube of Truth while the volunteer runs AV's flowchart, and coaches them afterwards. Meanwhile the practice page shows AV's cube footage, the flowchart and, at the end, the debrief.

**The spec is [`docs/prd.md`](docs/prd.md) (v0.2, 19 Dec 2026). Read it all, especially "What changed in v0.2", §2, §3.6, §4.1, §6 and §10.**

## Status

- **M0 (prove the hard part) is done.** The pilot in [`pilot/`](pilot/) passed in the Claude Android app and the ChatGPT app, by voice. Results and remaining tests: [`pilot/TEST-PLAN.md`](pilot/TEST-PLAN.md). Lessons: PRD §3.6.
- **M1 is built and running** (19 Dec 2026) at https://avpp.zenaitutoring.com (also avpp-next; `app/`, service `avpp-app`, port 6121). Blake asked for the switch so his existing connector uses it. The pilot service still runs on 6120 but gets no traffic; roll back by pointing the hostname at 6120 in `~/.cloudflared/config-avpp.yml`. Waiting on: Blake's design check and the voice acceptance tests in [`docs/m1-acceptance-tests.md`](docs/m1-acceptance-tests.md). Stop the pilot once he's happy.
- **Objection mix** (Blake, 19 Dec): the main objection practice is now one person raising the common objections (`content/objection-mix.yaml`) in a new random order each session, with "redo" for any one. Single-objection drills remain.
- **Practise a section** (Blake, 19 Dec, mode `seam`): start at any step with any character, already warmed up, and loop 1 to 6 steps ("like practising one bar of music"). Also offered from every debrief. Redos ("back one") are saved in `end_session.redos`.
- **After the second voice run** (objection mix, 19 Dec): `log_rep` returns the next step to say ("Objection 5 of 16…"), so the AI keeps its place through redos and doesn't repeat verdicts; the AI speaks objection numbers, never rep numbers. A read-only `lookup` tool searches AV's material (objections, video moments, principles, facts, steps) for questions asked mid-practice. The move vocabulary is data (`moves:` in `source/derived/objections.yaml`), shared by log_rep and the briefs. `end_session` field explanations live in the tool schema, not the brief (saves ~250 tokens per brief).
- **Latest handover:** [`docs/worklog/2026-12-19-m1-build-and-first-voice-runs.md`](docs/worklog/2026-12-19-m1-build-and-first-voice-runs.md) (what's open, what was learned).
- **Not in M1** (later milestones): practice codes and progress (M2), `/browse` (M4), accounts (M5). The `session_steps` / `session_principles` / `session_objections` tables are already filled for M2.

## How the app is put together

- `app/src/content/load.ts` reads **AV's own material straight from `source/`** (the verbatim flowchart, language rules, set lines) plus our catalogues in `source/derived/`, and joins them with our coaching layer in `content/` by stable step ids. Nothing of AV's wording is copied into `content/`. Everything is checked against JSON Schemas in `content/schemas/`.
- Every objection in `source/derived/objections.yaml` becomes a drill automatically; `content/drills/<objection-id>.yaml` replaces the automatic one with a hand-written drill.
- `app/src/brief.ts` builds the brief (PRD §6.3); the fixed wording is in `content/brief/`. `npm run brief -- coached 05-ray-farmer` prints one.
- The running app reloads content when files change; a broken edit is logged and the last good content stays live.

## Updating content

- **Small edits** (a character, a drill, a fact, a mode): edit the YAML/Markdown, run `cd app && npm run content:check`, commit. The live app picks it up within a second.
- **AV publishes something new** (protocol, slides, Masterclass, example videos): run `scripts/update-av-content.sh` on zen, optionally with a hint (`scripts/update-av-content.sh "new masterclass: https://youtu.be/…"`). It runs Claude Code headless with [`scripts/update-av-content.prompt.md`](scripts/update-av-content.prompt.md) on a new branch: fetch, diff, re-transcribe the flowchart, add video moments and objection guidance, run every check, commit on the branch, and report what needs a human decision. Review, then merge into `main`.
- **Safety nets:** if AV rewords or reorders steps, `content:check` says which coaching entries no longer match; if the derived files were written for an older protocol than the flowchart, it warns (`protocol_date`). A test simulates AV swapping two steps.

## How to build (for the coding agent)

1. Read `docs/prd.md`, this file, `pilot/TEST-PLAN.md`, and skim `pilot/server.mjs` (brief builder, roleplay state blocks, tool descriptions, stateless transport).
2. Plan M1 in small phases and commit after each. Suggested order:
   1. App skeleton: TypeScript, Express, MCP SDK 1.32.x, SQLite, content loader with JSON Schema validation, CI test script.
   2. `content/` built from `source/`: flowchart (`flowcharts.yaml`), rubric (C1–C13 with the v0.2 C2 and AV language rules), modes, 8 starter characters (PRD §3.1, §5.2), objections (`source/derived/objections.yaml`), drills, video moments (`source/derived/video-moments.yaml`), facts (marked "needs organiser review").
   3. MCP tools and the brief builder (PRD §6.2–6.4). Keep the pilot's roleplay-state blocks, opening line and end phrases word for word unless tests show a better version.
   4. Practice page, home page, feedback (PRD §6.5, §6.7). Then the design check with Blake.
   5. Tests: unit tests, an MCP smoke test, and the **roleplay acceptance tests** (PRD §10 M1), written as a manual checklist for Blake to run by voice in both apps.
3. **Run it on zen next to the pilot.** Take a new port: `ports status`, then `ports add <port> "AVPP app" --category web_services --container avpp-app`. Run it as a systemd **user** service like `~/.config/systemd/user/avpp-pilot.service`. For a public test URL, add a second hostname to the existing tunnel config `~/.cloudflared/config-avpp.yml` (e.g. `avpp-next.zenaitutoring.com` → the new port), run `cloudflared tunnel route dns avpp avpp-next.zenaitutoring.com`, then `systemctl --user restart cloudflared-avpp`. Once Blake has tested and approved it, point `avpp.zenaitutoring.com` at the new app and stop the pilot.
4. Commit finished work on `main` with clear messages. Push to `origin` (public GitHub: `blakesims/av-practice-portal`). Never commit `media/`, `pilot/data/`, `app/data/` or anything with secrets.

## Running things on zen

| What | Where / how |
|---|---|
| Repo | `~/repos/personal/av-practice-portal` |
| App (M1) | `systemctl --user status avpp-app` (port 6121, registered with `ports`; unit copy in `app/deploy/`). Data: `app/data/avpp.sqlite` (mode 0600). Checks: `cd app && npm run ci`. Feedback: `npm run feedback:export` |
| Pilot service | `systemctl --user status avpp-pilot` (port 6120, registered with `ports`) |
| Public tunnel | `systemctl --user status cloudflared-avpp`, config `~/.cloudflared/config-avpp.yml`: both `avpp.zenaitutoring.com` and `avpp-next.zenaitutoring.com` → app :6121 (pilot :6120 unrouted) |
| Pilot data | `pilot/data/` (sessions, `events.jsonl` tool-call log, `feedback.jsonl` mode 0600) |
| Evidence (tool-call log) | https://avpp.zenaitutoring.com/log |
| Cube footage | originals `media/footage/` (gitignored); web transcode `media/web/main-english-720.mp4` (178 MB, 720p, silent). Make more with `ffmpeg -i in.mp4 -vf scale=-2:720 -c:v libx264 -crf 28 -preset medium -an -movflags +faststart out.mp4`. Fetch more reels: `python3 scripts/fetch_sources.py --only footage --footage all` |
| Refresh sources | `python3 scripts/fetch_sources.py [--only site\|videos\|channel\|footage] [--video <youtube-id>]` (YouTube works from zen, not from Blake's Mac) |

## What's in `source/` and `docs/`

| Path | What | Notes |
|---|---|---|
| `source/av-activism101/flowcharts/flowcharts.yaml` | **All three AV flowcharts, structured** (verbatim AV wording): per step the question, principle, guidance and follow-ups; plus how-to-use rules, set lines, core principles, control points, language rules, version differences | Authoritative: Outreach Protocol, last updated 3 Dec 2026 |
| `source/av-activism101/flowcharts/README.md` | Readable version with Mermaid diagrams | |
| `source/av-activism101/protocol/`, `slides/` | Protocol PDF and Masterclass slides (Feb 2026) with text extracts and page images | Slides: do's and don'ts, language rules, older flowchart |
| `source/av-activism101/core-principles/` | 9 principle slides + text | |
| `source/videos/` | 17 videos (Masterclass 70 min, Volunteer Briefing, 15 real examples): timestamped `transcript.md`, raw `captions.en.json3`, `metadata.json` | Auto-captions, no speaker names; `>` marks some speaker changes |
| `source/derived/objections.yaml` | 35 objections: kind, typical lines, AV move, timing rule, guidance with citations, drill setup, coach checks | From `docs/objection-handling-research.md` |
| `source/derived/video-moments.yaml` / `.md` | Timestamped moments in the videos (link to the second), tagged by step, objection, principle | For "watch how it's done" links (PRD §5.6) |
| `source/footage/manifest.json` | Every official footage file (Drive id, group, size, duration) | |
| `source/channel-catalog.md`, `source/resources.md` | All 301 AV channel videos; every other link (meditations: optional links only) | |
| `docs/objection-handling-research.md` | How AV handles objections, with evidence | Basis of PRD §4.1 and C2 |

## Findings to keep in mind

- **Three flowchart versions are in circulation.** Use the Dec 2026 protocol. The example videos and the Masterclass use older orders: use them for tone, objections and real reactions, not for step order.
- **AV language rules:** the coach and the outreacher role never say "meat-eater", "omnivore", "carnivore", "carnism", "vegan journey", "baby steps", "plant based", or "it" for an animal. Say "you are responsible for this".
- **Objections:** the move depends on the kind of objection, not the step (PRD §4.1, C2). C4, C13 and the polite looper have no AV source. They're flagged for Paul; don't drop them or change them silently.
- **Footage:** blurred until the volunteer taps play, muted. The "No Blood" reel is "less graphic", not "non-graphic".
- **Video 07** ("MMA Athlete…") is dead on AV's page. The re-upload is `v_ibq2BZhl4`.

## Platform caching (found 19 Dec 2026)

- **The Claude app keeps the tool list from when the connector was added** and doesn't fetch it again (no `initialize` / `tools/list` from `Claude-User` in the events log). After changing tool parameters, users must remove and re-add the connector. Keep new parameters optional, and keep values the old pilot list sent (e.g. log_rep `move`) accepted.
- **Cloudflare tells browsers to cache `/assets` for 4 hours** whatever the app sends. Pages are served with `?v=<mtime>` on every asset link, so don't link assets any other way.

## Risks at the seam (AI app ↔ MCP server ↔ practice page)

The pilot settled the first four. These stay relevant:
1. **Voice calls our tools:** proven on Claude Android and ChatGPT. Fallback if a platform changes: type the start line, then switch to voice.
2. **Linking chat to page:** proven with a spoken 4-digit code (page-first).
3. **The page can't follow the conversation live:** by design. It shows "live" between `start_session` and `end_session`, plus drill reps via `log_rep`.
4. **The session must be closed:** use `end_session` with the stop phrases in its description, a timeout state on the page, and progress that never depends on it.
5. **Models fall back to being an assistant** (seen in ChatGPT): roleplay-state blocks at the top and bottom of the brief, with a worked example. Re-test on every brief change.
6. **Weaker models in voice** (free Claude plan): not yet tested. Measure the brief size and keep it under about 6k tokens.
7. **Self-grading is unverified.** Don't present debriefs as authoritative. A future eval set: speaker-label the 15 example transcripts and tag the steps.
8. **Phone-only volunteers:** test T5 in `pilot/TEST-PLAN.md`. Don't assume two screens.
9. **Platform drift:** keep a no-MCP fallback ("copy this brief into any AI chat").

## Open questions

See PRD §11. The most urgent: licence (needs Paul); Paul's view on C2/C4/C13 and on showing the footage on the portal; the domain; and volunteer-support and safety links.
