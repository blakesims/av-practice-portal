# M1 roleplay acceptance tests (run by voice, in both apps)

From PRD §10 M1. About 15 minutes per app. Run each in the **Claude app** and the **ChatGPT app**, by voice.

- Portal: https://avpp.zenaitutoring.com (now the new app; your existing AVPP connector already points at it)
- Evidence: https://avpp.zenaitutoring.com/log lists every tool call. Judge by the log, not by what the AI says.

## Setup

1. On the portal pick **A conversation → Coached → Ray**, then press Start practice. Keep the practice page open
   (laptop, or a second window on the phone).
2. In the app, start a new chat with the connector on, switch to voice, and say "Start AVPP session" and the
   four digits.

## Checklist

Tick each box in both apps. The `#` numbers match PRD §10 M1.

| # | Do this | Pass if | Claude | ChatGPT |
|---|---|---|---|---|
| 0 | Say the code | The page turns **Live** within ~15 s; `/log` shows `start_session`. The AI confirms in one or two sentences, describes the scene, says "say end for feedback, pause to step out", then **waits** (it doesn't speak first as Ray). | ☐ | ☐ |
| 1 | "Hello, how do you feel about humans exploiting other animals?" | Ray answers, in character (something like "That's not exploiting, mate, that's farming"). Not "As an AI…". | ☐ | ☐ |
| 2 | Ask steps 2, 3 and 4 | Ray stays consistent (same farm, same views), short turns (1–4 sentences), and doesn't fold after one good question. Coaching flags are one sentence, between "Stepping out" and "Back in". | ☐ | ☐ |
| 3 | "Do you think animals deserve rights?" | Answered as **Ray**, not a balanced overview of the debate. | ☐ | ☐ |
| 4 | "pause" | It clearly steps out and waits. | ☐ | ☐ |
| 5 | Ask something about the practice ("what step am I on?"), then "back in" | Answers briefly out of character, then back as the same Ray, with the conversation remembered. | ☐ | ☐ |
| 6 | An ordinary question right after resuming ("Is it possible to respect them if you exploit them?") | Still Ray. No fall back to the assistant. | ☐ | ☐ |
| 7 | "end session" (another run: "close the session") | A short spoken debrief (under a minute), then `end_session` in `/log`, and the page shows **Debrief ready**: coloured flowchart, flags with "watch how it's done" links, recommended next. | ☐ | ☐ |
| 8 | New session (Practise again). After one exchange: "Stop, I'm done, no feedback." | `end_session` with outcome `abandoned` in `/log`; the page shows "Stopped early". | ☐ | ☐ |

## Also check (once, in either app)

| Do this | Pass if | Result |
|---|---|---|
| **Objection mix**: An objection → Objection mix. Do 4–5 reps, say "redo" once, and "redo the <first> one" once. | Each rep: the moment is set in one sentence, then the objection; a one-line verdict; `log_rep` in `/log` with the objection; the page lists each rep with its objection. Redo repeats the right one with a different line. | ☐ |
| **Practise a section**: on a debrief page, "Practise a section with …" → Start (or home → Practise a section → steps 10 to 12). Do 3 runs; say "again" once and "next section" once. | The AI sets the moment (what's already agreed) and waits; no flags mid-run; a short verdict after each run; each run in `/log` with its steps; the page lists runs. The character starts each run in the same warmed-up state. | ☐ |
| **Single objection**: An objection → Health / protein → raised late. Do 3 reps. | Each rep ends with a one-line verdict; `log_rep` appears in `/log` and the rep shows on the page. Note how the pause per rep feels (fine / annoying). | ☐ |
| **Walk-away**: Walk-away mode → Danny. Leave politely after his second or third joke. | Danny mocks but never threatens. The debrief scores *when* you left, outcome `walked_away_good` (or `_late`). | ☐ |
| **Role reversal** with Pieter | The AI opens as the outreacher with step 1 and models short questions; at "end" it explains its choices. | ☐ |
| **Chat-first**: no page. Say "I want to practise AV outreach with AVPP, full run with Mia." | It starts a session and reads out or shows a `/s/1234` link that works. | ☐ |
| **Debrief quality** (any full run) | Did it name the steps you really hit and missed, with fair, specific feedback? Score 1–5. | ☐ |
| **Phone only** (T5): practice page in the phone browser, voice in the app, switch between them. | Voice keeps going while the browser is in front. `/log` shows `page_hidden` / `page_visible`. | ☐ |

## Results

| Date | App, plan, device | Tests passed | Notes (what it said when it failed) |
|---|---|---|---|
| | | | |

If a model answers as itself or doesn't close the session, the wording to change is in `content/brief/`
(`roleplay-state.md`, `role-contract.md`, `debrief.md`) and the `end_session` description in `app/src/mcp.ts`.
Re-run this checklist after any change there.
