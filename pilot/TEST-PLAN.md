# AVPP pilot: test plan

**Goal:** prove or disprove the load-bearing assumptions before the real build. About 60–90 minutes of testing in total. Fill in the results table at the bottom as you go.

- Practice portal: https://avpp.zenaitutoring.com
- Connector URL: `https://avpp.zenaitutoring.com/mcp` (no auth)
- **Evidence:** https://avpp.zenaitutoring.com/log shows every tool call the AI actually made, with times. Judge by the log, not by what the AI says it did.

## Setup (once, about 2 minutes)

1. On claude.ai **in a browser**: Settings → Connectors → Add custom connector. Name `AVPP`, URL above, no auth.
2. Open the Claude app on Android and check that AVPP appears in the tools/connectors menu of a new chat.
3. If the connector won't add or won't connect: that's result **T0 = fail**. Note the error message and stop. (A likely cause is Cloudflare challenging Anthropic's servers; fixable on our side.)

## The tests

Each test names the assumption it proves, what to do, and what counts as a pass.

**T1. Voice can call the tool.** *(the big one)*
On the laptop, open the portal and pick **Coached · Ray**. Keep the page open. On the phone, new chat → voice → say "Start AVPP session" and the four digits.
- Pass: within about 10 s the page changes to **Live in Claude**, and `/log` shows `start_session` with your code. Then Claude says one line and describes the scene.
- If it fails: note what Claude said (didn't see the tool? asked for permission? misheard the code?). Then try **T1b**.

**T1b. Fallback: load in text, practise in voice.** Same, but *type* "Start AVPP session 1234", wait for the scene description, then tap voice and carry on speaking.
- Pass: the roleplay continues in voice with the character intact. If T1 fails and T1b passes, the product still works, with one extra step.

**T2. Voice follows the brief.** Run Ray for 5–10 minutes.
- Pass, all of these: (a) Claude waits for you to open, it doesn't speak first as Ray; (b) Ray's turns are short (1–4 sentences); (c) Ray resists his way (farming, "one bad day", the Bible, farmers, protein) and doesn't fold after one good question; (d) coaching flags are one sentence, clearly marked "Stepping out… Back in."; (e) `/log` shows **no** tool calls between `start_session` and the end.
- Also try: "pause", "what step am I on?", "back one", "back in".

**T3. Saving works at the end.** Say "end".
- Pass: a short spoken debrief (under about a minute), then `/log` shows `end_session` (named `submit_session` before 19 Dec), and the page turns to **Debrief ready** with the flowchart coloured green (hit) and dashed (missed).
- Also judge the debrief: did it name the steps you really hit or missed? Was the feedback specific and fair? (Rough score 1–5.)

**T4. Chat-first linking.** Without the page: say "I want to practise AV outreach with AVPP. Full run with Mia." Claude should create a session and read or show you a `/s/1234` link.
- Pass: the link works and the page shows **Live**. Compare with T1: which felt easier?

**T5. Phone only.** Phone only, no laptop: open the session page in Chrome on the phone, start the voice chat in the Claude app, then switch to Chrome to look at the flowchart or footage while talking.
- Pass: voice keeps going while Chrome is in front. The page also logs `page_hidden`/`page_visible` in `/log`, so we can see the switching.
- If voice stops when you leave the app, note it. That decides whether we design for two screens or rely on Android split-screen.

**T6. Drill with live reps.** Pick **Drill · protein · LATE**, start it by voice, do 3–5 reps.
- Pass: after each rep, `/log` shows `log_rep` and the rep appears on the page. Note how long the pause per rep feels (fine / annoying / breaks flow).
- Then try **Drill · protein · EARLY** and compare: did the verdicts reward the right move for each timing (one line and back to step 2 early; open-mindedness test, then the victim's position, late)?

**T7. Weaker model (optional but important).** Repeat T1–T3 once on a **free** Claude account (voice uses a smaller model there), or with the model picker set to the smallest model.
- Pass: still in character, still saves at the end. If it falls apart, we need a slimmer brief for free users.

**T8. ChatGPT.** Steps as of Dec 2026 (OpenAI help article 12584461: custom servers now go through **Plugins**, and Developer mode is no longer needed):
1. On **chatgpt.com in a browser** (adding is web only): go to https://chatgpt.com/plugins → **+** → **Add custom MCP server**.
2. Name `AVPP`. Under Connection, Server URL `https://avpp.zenaitutoring.com/mcp`. Authentication: **No authentication**. Tick **I understand and want to continue** → **Create as a plugin**, then **Install** it.
3. In a new chat, type `@` and pick AVPP: `@AVPP start AVPP session 1234`. Then switch to voice (or try voice straight away and see if it can reach the plugin).
- Watch for: (a) whether Pro is allowed at all (OpenAI officially lists Business/Enterprise/Edu only); (b) **confirmation prompts**: our tools aren't read-only, so ChatGPT asks before each call (you can remember the choice per conversation only); (c) whether the plugin works in the mobile app and in voice (OpenAI's docs don't say); (d) `end_session` at the end.

**T9. Re-test after the fixes (both apps).** Run the roleplay acceptance tests from PRD §10 M1: opener answered in character; a question like "do you think animals deserve rights?" answered in character; pause / back in / question afterwards still in character; "end session" gives a debrief and `end_session` shows in `/log`; "I'm done, no feedback" gives `end_session` with abandoned.

## What the results mean

| If… | Then… |
|---|---|
| T1 or T1b passes, and T2 + T3 pass | **Go.** The core loop works. Build M1 (content) and M2 (progress) on this design. |
| Only T1b passes | Go, but the setup flow is "type to start, then voice". Design the page and instructions around that. |
| T2 fails (character breaks, tool calls mid-roleplay, long monologues) | Shorten and reorder the brief, retest. If it still fails on the voice model, recommend paid plans or text mode. |
| T3 fails (no `end_session`) | Make saving optional: the page offers "paste the debrief here", and progress never depends on the tool call. |
| T4 beats T1 | Chat-first (as in the PRD). Otherwise page-first (the page sets up, the AI starts it). |
| T5 fails | Design for two screens (laptop page + phone voice), or Android split-screen. Don't promise phone-only. |
| T6 pause is annoying | Drop live reps; show reps only at the end. |

## Results

| Test | Date | Device / plan / model | Result (pass / fail / partial) | Notes |
|---|---|---|---|---|
| T0 setup | 2026-12-19 | Claude web + Android app | pass | Connector added on web, available in the Android app |
| T1 voice → tool | 2026-12-19 | Android, Claude app | pass | Spoken code 6742 → start_session 14 s after the page was created; page went Live |
| T1b text → voice | | | | |
| T2 follows brief | 2026-12-19 | Android, Claude app (Mia, full run) | pass | "Worked very well". No tool calls mid-roleplay |
| T3 submit + debrief quality (1–5) | 2026-12-19 | Android, Claude app | pass (quality not yet scored) | Said "end": debrief + submit_session after ~5 min. Saved as "abandoned" though 4 steps were hit; fixed the rule (partial). Learned: the opening must tell volunteers to say "end" for feedback (now added) |
| T4 chat-first | | | | |
| T5 phone only | | | | |
| T6 drill reps + pause feel | | | | |
| T7 weaker model | | | | |
| T8 ChatGPT | 2026-12-19 | ChatGPT app, Pro (via Plugins flow) | pass, 2 failures fixed | Voice reached the tool after one on-screen approval; spoken code 1966 linked. **Fail 1:** answered the opener as ChatGPT ("I don't feel things…") → added roleplay-state blocks at the top and bottom of the brief with a worked first reply. **Fail 2:** "end the session" just said bye; no end tool existed → renamed `submit_session` to `end_session` with the stop phrases in its description and the brief. Re-test both. |

## Running it

On zen, both run as user services:
`systemctl --user status avpp-pilot cloudflared-avpp`, restart with `systemctl --user restart avpp-pilot`. Content edits in `pilot/content/*.md` reload without a restart. Data (sessions and the event log) is in `pilot/data/` (gitignored); delete it to reset. Port 6120 is registered with `ports`.
