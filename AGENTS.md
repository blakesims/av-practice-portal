# AV Practice Portal (AVPP): agent handover

A free, open-source voice practice partner for Anonymous for the Voiceless (AV) street outreach. A volunteer connects our MCP server to their own Claude or ChatGPT. The AI then plays a member of the public at a Cube of Truth while the volunteer runs AV's flowchart, and coaches them afterwards. The full spec is [`docs/prd.md`](docs/prd.md) (PRD v0.1, 19 Dec 2026). Read it first.

## Status and the one rule

**Source material is collected and structured. A pilot (proof of concept) is running; the real product is not built yet.**

**Pilot:** [`pilot/`](pilot/), live at https://avpp.zenaitutoring.com (connector: `/mcp`, test log: `/log`). It's a deliberately minimal Node server: 3 MCP tools (`start_session`, `log_rep`, `submit_session`), 4 scenarios, a page-first session code, a practice page that polls for state, and an event log. Its only job is to prove or disprove the load-bearing assumptions in [`pilot/TEST-PLAN.md`](pilot/TEST-PLAN.md). **Read the filled-in results table there before designing anything.** Pilot code is throwaway; carry the lessons forward, not necessarily the code.

**Do not start building (PRD milestones M0+) until Blake has reviewed and approved a mockup of the practice page.** Mockups are in [`mockups/`](mockups/). Iterate on those first. Current version: [`mockups/practice-page-v1.html`](mockups/practice-page-v1.html) (open it in a browser; the controls at the top switch layout A/B/C and state waiting / live / debrief / objection drill).

## Changes since PRD v0.1 (from Blake, 19 Dec 2026)

These override the PRD where they conflict.

1. **Name.** The product is the **AV Practice Portal (AVPP)**. The PRD's "web companion" is the portal.
2. **Practice flow.** The volunteer tells Claude/ChatGPT they want to use the connector. The AI helps them set it up, then gives them a **link to their AVPP practice page**. They practise with two tabs open:
   - **Tab 1, AVPP practice page:** optionally shows the flowchart, optionally plays the **real Cube of Truth footage** (as it would be playing on the screens at a cube, for realism), and possibly session info.
   - **Tab 2, their AI chat** (voice or text), connected to our MCP server, where the roleplay actually happens.
   The volunteer starts the session whenever they want.
3. **Cube footage is a first-class feature.** AV's official footage is listed in [`source/footage/manifest.json`](source/footage/manifest.json). The main English reel and the non-graphic supercut are downloaded on zen in `media/footage/` (gitignored). Before serving, transcode to a web size (for example `ffmpeg -i in.mp4 -vf scale=-2:720 -c:v libx264 -crf 28 -preset slow -an -movflags +faststart out.mp4`; the screens are silent, so drop audio unless AV says otherwise). Alternative with zero bandwidth: embed the public Drive file (`https://drive.google.com/file/d/<id>/preview`). Weigh this against hosting cost (PRD §12: under ~US$10/month). Offer the "No Blood" cut as a gentler option, but don't call it non-graphic: it still shows injured animals. Call it "less graphic".
4. **Meditations** are optional extra links only ([`source/resources.md`](source/resources.md)), not part of the core product.
5. **Objection drills are their own section.** Volunteers pick one objection (health included) and drill it over and over until they find a response that works for them. The point is not fixed wording. It's choosing the right *move* for the objection and the moment: for example, put them in the victim's position, or park it ("we'll come back to that") until the foundation is built (respect, and exploiting isn't respecting). Blake's working hypothesis is that timing decides it: park an objection raised before the foundation, address it once the foundation is built. The research in [`docs/objection-handling-research.md`](docs/objection-handling-research.md) (35-objection catalogue in [`source/derived/objections.yaml`](source/derived/objections.yaml)) tested that against AV's own material. **Finding: the move depends on the kind of objection, not the step.** Moral excuses get the victim's position at any step (the protocol puts it at step 4, inside the foundation). Practical barriers (health, cost, family) raised early get one line ("why, not how") and are drawn out properly at step 10. Health and environment are side topics at every step. The PRD's C2 ("always park until the foundation") conflicts with this; the pilot already uses the AV-based rule. The report also flags that AV gives no support for C4 or C13, and that the polite-looper character clashes with AV's "3 objections then move on". Raise these with Blake and Paul; don't resolve them silently. Drills should let the same objection be set early or late. Open design choice (in the mockup): show each rep live on the practice page (needs one quick tool call per rep, so a short pause between reps in voice) or only at the end.
6. **Hosting:** Blake's server `zen` (repo at `~/repos/personal/av-practice-portal`), not a separate VPS for now. Use the `ports` CLI (`ports status`, then `ports add`) before taking a port.

## The seam: risks to settle before building

The product spans three things we only partly control: **the AI app** (Claude or ChatGPT, often in voice), **our MCP server**, and **the AVPP page** in a browser. Each risk below sits where two of them meet. M0 should test the first four directly.

1. **Does voice mode call our tools at all?** Everything depends on it, and the platforms change often. Fallback that keeps the product working: **load in text, practise in voice.** The volunteer types "start AVPP", the brief loads through a normal text tool call, then they tap voice in the same chat. The brief is already in context, so voice needs no tool calls until the end.
2. **Linking the chat to the right page (identity).** The MCP endpoint is authless, so the server only knows who's who if the model passes the right code. Practice codes spoken in voice can be misheard ("green otter 4821"). **Recommended flip: make the page the control centre.** The volunteer picks mode, character or drill on the page (easy to do by tapping). The page shows a short spoken start code ("Say: start AVPP session 4729"). The model calls `start_session(code)` and gets exactly what the page set up. Choosing options by voice is the error-prone part; a 4-digit number is easy to say and to hear. This also links page and chat with no account.
3. **The page can't follow the conversation live.** No tool calls during roleplay means the page only hears from the server at start and at end. So during a session the page is a reference card plus footage, not a live tracker. That's fine, but say so on the page (the mockup does). Live tracking would need a tool call every turn: slow in voice, and models forget. Middle ground: one call per rep, in drills only (a natural pause).
4. **`submit_session` may never happen.** People close the app, voice models skip end-of-session tool calls, and the results JSON is a lot to produce in voice. Keep the schema small (outcome, steps hit/missed, top 3 flags, next practice), give the page a timeout state ("no debrief received; ask your AI to submit, or paste its debrief here"), and never make progress depend on it.
5. **Weaker models in voice.** Claude free voice runs on a small model, and ChatGPT's realtime voice model is different from its text model. Expect worse character consistency, brief-following and self-grading. Keep the brief short and ordered (PRD §6.3), test on the weakest model first, and consider a "lite" brief.
6. **Self-grading is unverified.** The volunteer's own model scores the volunteer, from a speech-to-text transcript, and we store what it says. It's fine for low-stakes progress, but don't present it as authoritative. The eval set (example transcripts) tells us how good it is.
7. **Phone-only volunteers.** Many will have only a phone. If they switch to the browser for the page, the voice app may pause. Test iOS and Android in M0. Options: laptop page + phone voice (most robust), or Safari picture-in-picture for the muted footage over the voice app. Don't design assuming two screens.
8. **Plan limits.** A 20-minute voice session on a free plan may hit usage caps. The free Claude plan allows one custom connector. ChatGPT needs a paid plan plus developer mode. Claude is the realistic primary platform.
9. **Platform drift.** Any of this can change without notice. Keep a no-MCP fallback: the brief is plain text, so the page can offer "copy this into any AI chat" (with no progress tracking). That way a broken connector never means a broken product.

The open decision for Blake: **page-first** (the page sets up the session and the AI just starts it, as in point 2) or **chat-first** (everything chosen by voice, as in the PRD). The mockup currently shows chat-first.

## What's in `source/`

| Path | What | Notes |
|---|---|---|
| `source/av-activism101/flowcharts/flowcharts.yaml` | **All three AV flowcharts, structured.** Per step: question, principle, principle text, guidance, follow-ups. Also how-to-use rules, set lines, core principles, control points, language rules, and a version-differences list | Verbatim AV wording. Build `content/flowchart/flowchart.yaml` (PRD §5.1) from this |
| `source/av-activism101/flowcharts/README.md` | Human-readable version with Mermaid diagrams and a version comparison | |
| `source/av-activism101/protocol/` | Outreach Protocol PDF (last updated 3 Dec 2026), `.txt` layout extract, `.pages.md` text per page, page PNGs | **Authoritative** flowchart source |
| `source/av-activism101/slides/` | Masterclass presentation (Feb 2026), same formats, 61 pages | Do's and don'ts, language rules, older flowchart |
| `source/av-activism101/core-principles/` | 9 principle slides + text | |
| `source/av-activism101/page-data.json` | Structured data behind the Activism 101 page | Every link, title, video id |
| `source/videos/` | 17 videos: Masterclass (70 min), Volunteer Briefing, 15 real outreach examples. Each has `transcript.md` (timestamped, chapters, description), `transcript.txt`, raw `captions.en.json3`, `metadata.json` | YouTube captions. `>` marks a speaker change where YouTube detected one. No speaker names |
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
