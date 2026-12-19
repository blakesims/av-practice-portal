# PRD: AV Practice Portal (AVPP): a voice roleplay trainer for AV outreach

**Status:** v0.2, ready to build (updated after the pilot, 19 December 2026). v0.1 was the handover draft.
**Owner:** Blake
**Date:** 19 December 2026
**Licence:** Free and open source, built for the Anonymous for the Voiceless (AV) volunteer community. Used with permission from AV's founder, Paul.

### What changed in v0.2

- **Name:** AV Practice Portal (AVPP). The "web companion" is the **portal**, and its main screen is the **practice page**.
- **The pilot passed (§2, §3.6).** The connector worked by voice in the Claude Android app and in the ChatGPT app. The brief was followed, the session was saved at the end, and a spoken 4-digit code linked the chat to the page. Two failures were found and fixed: the model answered as itself instead of the character, and it didn't close the session on "end session". The fixes are now requirements.
- **Page-first sessions (§6.1, §7).** The volunteer sets up on the practice page and says a 4-digit code to their AI. Chat-first still works.
- **The practice page (§6.5)** shows AV's cube footage and the flowchart next to the AI tab. Mockup: `mockups/practice-page-v1.html`.
- **Objection drills are their own section (§4.1, §5.3).** AV's rule is "the move depends on the kind of objection, not the step". That replaces C2's "always park".
- **Video moments (§5.6):** coaching links to timestamped moments in AV's Masterclass and real outreach examples.
- **Feedback button (§6.7)** on every page, stored privately on the server.
- **Tools renamed:** `submit_session` → **`end_session`**. Added `log_rep` for drills (§6.2).
- **Hosting:** Blake's server `zen` behind a Cloudflare tunnel (§9).
- **Authoritative flowchart:** AV's Outreach Protocol, last updated 3 Dec 2026, is in `source/` (§5.1).

---

## 1. Background

### 1.1 What AV outreach is

Anonymous for the Voiceless runs street outreach called the **Cube of Truth**. Masked volunteers stand in a square holding screens that show footage from animal farms and slaughterhouses. Other volunteers ("outreachers") talk with members of the public who stop to watch. The conversations follow AV's **flowchart**, a structured series of Socratic questions. It starts from the person's own values and leads them toward the conclusion that living vegan follows from what they already believe.

The flowchart has recently been updated. Volunteers who haven't done outreach in a while, and all new volunteers, need practice. Right now the only way to practise is on real people at a real cube. That is high stakes, slow (one conversation every 10–20 minutes) and intimidating for new volunteers.

### 1.2 What we're building

**A practice partner the volunteer talks to by voice.** The volunteer opens Claude (or ChatGPT) voice mode on their phone, and the AI plays a member of the public at a cube. The volunteer runs the flowchart. Afterwards the AI coaches them: which flowchart steps they covered, which they missed and where those would have fitted, where they rambled, where they took the bait, and where they should have walked away.

Think of it like **musical scales and pieces**. You can run a whole conversation (a piece), or drill one tricky step or objection over and over (scales).

**Two tabs.** The roleplay happens in the volunteer's own AI app, connected to our MCP server. Next to it they have the **AVPP practice page** open: it can play AV's real Cube of Truth footage (as on the screens at a cube, for realism), show the flowchart, and show the session and debrief. The practice page is where they set up a session. Their AI is where they talk.

### 1.3 Where this came from

Blake prototyped this informally in a long Claude conversation, in both text and voice. Everything in §3 comes from that session. The prototype showed that it works well: the AI can hold a consistent character, raise realistic objections, and give sharp, specific feedback. What the prototype lacked:

- **Consistency across sessions.** Characters were improvised, so the same "type" behaved differently each time.
- **Structure.** Modes (line by line, rewind, role reversal) were negotiated ad hoc every time.
- **Memory.** There was no record of progress, weak steps or which characters had been practised.
- **Shareability.** Other volunteers would have to reinvent the whole prompt.

This project packages all of that into an **MCP server** that any volunteer can connect to their existing AI assistant.

### 1.4 Constraints

- **Zero budget.** Blake can't pay for AI inference for volunteers. The volunteer's own Claude/ChatGPT subscription runs the model. Our server only serves content and stores progress.
- **Self-hosted** on a small VPS that Blake controls.
- **No account required.** A volunteer should be able to connect and start practising immediately. An account is optional, only for durable cross-device progress.
- **Free and open source.** Public repo, easy for other AV chapters to fork, translate and extend.

---

## 2. Platform reality (verified by the pilot, 19 December 2026)

Re-verify before launch, because these features change fast. Pilot details and results: `pilot/TEST-PLAN.md`.

| Platform | How a volunteer adds it | Tested in the pilot | Notes |
|---|---|---|---|
| **Claude** (web, iOS, Android) | claude.ai **on the web** → Settings → Connectors → Add custom connector (URL, no auth). Then it's available in the mobile apps. Free plan: 1 custom connector. | **Pass** on the Android app in voice: spoken code → `start_session` in 14 s; stayed in character; debrief and save on "end". | **Primary target.** Free-plan voice runs on a smaller model; test there too (open question 5). |
| **ChatGPT** | chatgpt.com **on the web** → Plugins (https://chatgpt.com/plugins) → **+** → **Add custom MCP server** → URL, "No authentication" → accept the risk notice → Create as a plugin → Install. In a chat: type `@` and pick it. No Developer mode needed any more (OpenAI help article 12584461). | **Pass with fixes** on the mobile app (Pro account): voice reached the tool, and the code linked. Failures: (1) it answered the opener as ChatGPT ("I don't feel things…"); (2) "end the session" just said goodbye without closing. Both are now fixed in the brief and tool design (§3.6). | OpenAI's docs officially list Business/Enterprise/Edu, but Pro worked. Tools without `readOnlyHint: true` ask for **on-screen approval** each conversation (seen at `start_session`). Only the first **512 characters** of server `instructions` are used. |
| **Gemini** | Custom MCP apps exist but require being 18+ **and in the US**. | Not tested. | **Out of scope for v1.** |

Transport: **Streamable HTTP over HTTPS** (stateless JSON responses worked with both). Legacy SSE is not needed.

## 3. What we learned from the prototype

This is the most important section. The design follows from it.

### 3.1 Difficulty ladder that worked

We ran characters in roughly this order, and the ramp felt right:

1. **Receptive, naive.** A young woman who didn't know free-range is footage too. Agrees quickly and asks "how do I start?" Good for warming up and learning the full sequence of steps.
2. **Receptive with mild objections.** Front-loaded, easy to answer (local butcher, "one bad day", protein, lions eat zebras, crop deaths).
3. **Same level, different flavour.** "Personal choice / you do you", "I don't like being told what to do", "I'm a uni student, vegan is expensive".
4. **Back-loaded objections.** Agrees with everything early, then resists at the later steps: "is anything stopping you?" (family, cooking for teenage sons), "defend animals?" (quiet supporter, donates monthly), "zero?" (what about my dogs?). **This was a key insight: real people often agree early and object late**, so volunteers need specific practice on the closing steps.
5. **Mixed objections throughout.** Older farmer: livelihoods, rural towns, "it's in the Bible / dominion", doctor says I need protein at 64.
6. **The polite looper.** Intelligent, well-read, engaged, never budges. He reframes respect as welfare, says "you're projecting a human mind onto a cow", and argues "if nobody eats cows there are no cows". This one exposed a deep objection (§3.4).
7. **The walk-away.** Smirking tourist with a beer: "Honestly? Hungry." "Show your face." "Did you respect your salad?" The lesson was to **recognise early that this isn't productive and leave politely**. Blake's feedback: the first version was *too* hostile to be useful practice. A walk-away character should be clearly unreachable but still realistic, and the skill being practised is *noticing and disengaging*, not winning.

**Calibration note:** in the prototype the AI tended to cave too easily at the mid levels ("you've been pretty easy on the last ones"). Characters need a defined **resistance profile** so they don't fold just because the volunteer asked one good question.

### 3.2 Coaching lessons (what good outreach sounds like)

These came up repeatedly. They should be encoded in the coaching rubric (§6.4) and flagged live in coaching modes.

| # | Principle | What it looked like |
|---|---|---|
| C1 | **One short question, then stop.** No speech before it. | Volunteer often recapped ("So you feel like you do respect animals mostly...") before asking. Just ask. |
| C2 | **Match the move to the kind of objection.** *(v0.2: replaces "park until the foundations are laid", per AV's own material; see `docs/objection-handling-research.md`.)* | A **moral excuse** (culture, religion, "humane" farming, "it's natural", "I like it") gets the victim's position **now**, even early: AV's protocol puts excuse-handling at step 4, inside the foundation. A **practical barrier** (health, cost, cooking, family) raised early gets one line ("this is about why, not how") and you carry on; it's drawn out properly at step 10. **Side topics** (environment, statistics) aren't argued. AV's shape is one short line, then the next flowchart question. Parking lines must be genuine: Blake **doesn't** like "good point" because it's insincere. |
| C3 | **Use their words, not yours.** | When the person defined exploit as "using someone in a way that hurts them", apply *their* definition to the hens. Tie every later step back to what they already said ("your words, not mine"). |
| C4 | **Drop a word that's in the way.** | The looper rejected "respect" as human-only. The fix was to swap in his own words ("something was taken from them, and that's wrong"). The point matters, not the vocabulary. |
| C5 | **Don't answer for them.** | "I would say that you feel like you are respecting animals, right?" is the volunteer answering. Ask "Do you respect them?" and let them own it. |
| C6 | **Don't give away the punchline, but do give facts they can't know.** | Bad: "They kill the male chicks. Do you know why?" Better: "They come from a hatchery. What do you think happens to the boy chicks?" **However,** Blake pushed back that the AI was over-rewarding concision. Briefly explaining something the person couldn't know (what a hatchery does, pointing at the screen) is fine and often strong. Balance: inform with facts, but let them draw the conclusion. |
| C7 | **One question at a time.** | "Do you know why that's done? And do you know what happens to the male chicks?" Pick one. |
| C8 | **Don't grant concessions you don't need to.** | "Both perspectives are valid" handed over the "personal choice" argument, and it took ages to win back. "I'm sure those hens are happy" was unnecessary. |
| C9 | **Don't take the bait into the "how" or your own story.** | On protein, the volunteer talked about his own marathons and squash. It works, but it takes the bait. Faster: "We can sort that out after. But should they be killed for it?" Then back to the victims. "I'm here for the why, not the how" worked well throughout. |
| C10 | **Victim-perspective / role reversal is the strongest lever.** | "If you were in their position, how quickly would you want this to stop?" cracked almost every receptive and semi-receptive character, especially at the later steps (defend, anything stopping you, cutting down). |
| C11 | **Get facts right; sceptics pounce.** | Corrections made during the prototype: dairy cows are usually slaughtered at around **4–6 years**, not 2 (first calving is around 2). On vegan dog food, say "there are complete vegan dog foods, talk to your vet". Evidence is promising but mostly owner surveys, so don't overclaim "plenty of studies". Cats are much harder. Maintain a vetted facts file (§5.4). |
| C12 | **Know when to walk away.** | Hostile, mocking, bad-faith, or the conversation is looping with no movement after several cycles. Ending politely is a skill, not a failure. |
| C13 | **For the "painless death" / "you're projecting" objection, move to the overlap of experience.** | See §3.4. |

*v0.2 note:* the objection research found no AV source for C4 or C13 (they came from the prototype), and the polite looper (character 6) clashes with AV's "after 3 objections, move on". These stay in, flagged for Paul to confirm (§11).

### 3.3 Interaction patterns that worked

- **"Stepping out."** The AI breaks character with a clear marker ("Okay, stepping out...") to give feedback, then steps back in. In voice this boundary has to be unmistakable.
- **Rewind / redo.** "Go back one level", "say that line again", "start again from the top". The volunteer retries the same moment. This was the single most useful thing for improving concision.
- **Volunteer-led pausing.** Blake frequently stopped mid-conversation to ask a meta question ("I'm stuck, what's the next step?", "have I captured this objection properly?"), then resumed. The system must handle "pause", "question", and "back in" gracefully.
- **Role reversal.** The volunteer plays the hard character and the AI plays the outreacher. Watching a model answer the polite looper concisely was very instructive: short questions, letting his answers do the work, swapping contested words.
- **Short scene-setting.** "Older bloke, sixties, akubra hat, grew up on a farm, frowning at the screen." One or two lines is enough.
- **The volunteer does the approach.** The character shouldn't speak first with an objection. The volunteer opens ("Hi, how do you feel about humans exploiting other animals?") and the character reacts. (In the first runs the AI opened with the objection, and Blake corrected it.)

### 3.4 The hard objection worth its own drill

The polite looper raised a subtle objection. When asked to imagine being the victim ("would you feel respected?"), he pointed out that the volunteer is asking about an experience in the **set difference**: things humans experience (feeling "respected", "being used") that animals may not. So the perspective-taking exercise feels like projection to him.

What worked in role reversal:
1. Stop using the contested word ("respected") with him.
2. Point at the **overlap**: wanting to keep living. "When she pulls back at the race, what does she want?" He has to say: to get away, not to die.
3. Test his real claim ("a painless death does no harm") on a case he can't dismiss: "Someone's asleep, alone, no family, killed painlessly. Did anything bad happen to them?" They lost their life/future.
4. "Does the cow have a life that can be taken from her?" Now he either drops the claim or says only human lives count, which is speciesism with no welfare cover.

This should ship as a **named drill** (§4, Drill mode).

### 3.5 Voice-specific lessons

- Character turns must be **short** (1–4 sentences). Long monologues kill the realism.
- **No markdown, lists or headings** in anything spoken.
- Coaching flags should be **one or two sentences** in live modes. Save detail for the debrief.
- Accents/dialect help immersion ("mate", "reckon", "ja"), but keep them light.
- Background tool calls are slow in voice. **Don't call tools mid-roleplay** (see §6.1).

---

### 3.6 Lessons from the pilot (December 2026)

The pilot (`pilot/`, live at https://avpp.zenaitutoring.com during testing) was a minimal server: 3 tools, 4 scenarios, the practice page and an event log. What it proved, and what it changed:

- **P1. The core loop works by voice** in the Claude and ChatGPT mobile apps: one `start_session` call loads the brief, the roleplay runs with no tool calls, and one call at the end saves it. One tool call during the session is correct.
- **P2. Spoken 4-digit codes link chat and page reliably** ("one nine six six" → 1966). Accept spoken number words as well as digits.
- **P3. Models fall back to being an assistant.** ChatGPT answered the opener "How do you feel about humans exploiting other animals?" as itself. A long brief isn't enough. The brief must open **and** close with an explicit **roleplay state** block (§6.3): who's speaking now, that every ordinary line is dialogue to the character, never answer as an AI, a worked example of the first reply, and the only reasons to step out.
- **P4. "End session" must map to a tool.** Saying goodbye left the session open. There's now an `end_session` tool whose description lists the stop phrases. The brief says the session isn't closed until it's called, and that a quick stop is still an `end_session` (outcome `abandoned`).
- **P5. Tell volunteers how to finish.** The opening line now includes "Whenever you want to stop, just say 'end' and I'll give you feedback. Say 'pause' any time to step out."
- **P6. ChatGPT asks for approval** before non-read-only tools (once per conversation, at start). It's acceptable, but the setup guide should warn volunteers.
- **P7. Brief size ~4.5k tokens** including the roleplay blocks. That's fine for both apps.

## 4. Practice modes

Each mode is a text file of instructions served by the MCP server. The volunteer picks a mode **on the practice page** (or by voice: "let's do line by line with the farmer").

| Mode | What happens | When to use |
|---|---|---|
| **Full run** | The character plays the whole conversation with no interruptions. The volunteer ends it ("end" / "I'm walking away" / reaches "vegan from now"). Then a full debrief. | Rehearsing the complete piece. |
| **Coached (line by line)** | After each volunteer turn, if something's worth flagging, the AI gives a **one-line flag** (out of character, clearly marked), then continues in character. Nothing to flag means no flag. | Building concision and question choice. |
| **Rewind** | Like Coached, but after a flag the AI **replays the character's previous line** so the volunteer can retry. The volunteer can also say "back one", "back two", "from the top" at any time. | Drilling a specific moment until it's clean. |
| **Role reversal** | The volunteer plays the member of the public (choosing or improvising a character), and the AI plays the outreacher, demonstrating good technique. Optional short commentary at the end on *why* it asked what it asked. | Learning by watching. Especially for hard characters. |
| **Drill (scales)** | Starts at a **specific flowchart step** with a character in a specific state. 5–10 reps with rotating variations, a one-line verdict per rep, then a summary. Objection drills (§4.1) are the main use. | Weak-step and objection practice. Recommended automatically from progress data. |
| **Walk-away** | A character who is unreachable in a specific way (mocking, aggressive, bad-faith, endless loop). The volunteer is scored on **how early and how gracefully** they disengage, not on persuasion. AV's rule: after about 3 objections with no real listening, move on; disengage with trolls quickly. | Safety and energy management. |
| **Free chat / coach** | Out of character. The volunteer asks about the flowchart, an objection, a fact. The AI answers from the served flowchart, facts, objection guide and video moments. | Study, meta questions. |

**Global voice commands** (every mode honours these; they're listed in the brief and the server instructions):
`pause` / `stop` (step out), `back in` / `resume`, `back one` / `redo`, `from the top`, `next character`, `harder` / `easier`, `what step am I on?`, and **`end` / `end session` / `close the session` / `finish` / `debrief`**, which always means debrief + `end_session`.

### 4.1 Objection drills (a section of its own)

Volunteers pick one objection, health included, and drill it over and over until they find a response that works for them. **It's not about fixed wording. It's about choosing the right move for this kind of objection at this moment**, in AV's terms:

| Kind of objection | Examples | AV's move |
|---|---|---|
| Moral excuse | culture/tradition, religion/dominion, "humane"/local farm, "it's natural", "I like the taste", "one bad day" | Victim's position, at any step: "Would that be an acceptable excuse to justify exploiting you?" Then back to the step's question. |
| Practical barrier | health/protein, cost, cooking, family, "I'll cut down" | Early: one line ("this is about why, not how") and on to the next flowchart question. At step 10: draw them all out ("anything else stopping you?"), test open-mindedness ("if X wasn't an issue, would you live vegan?"), give at most one factual line (AV's health line), then the victim's position. |
| Side topic | environment, statistics, plants feel pain (often) | Don't argue it. One line at most, then back to the victims. |
| Hedge at the close | "I'll try", "I hope so", "maybe" (seen in 7 of the 15 examples) | Victim's position applied to the hedge: would you accept "I'll try" from someone doing this to you? |
| Bad faith / trolling | mocking, looping, "show your face" | Walk away by the third strike. AV's disengagement line. |

- **The same objection can be set "early" or "late"** (before or after respect and "exploiting isn't respect" are agreed), because the best move changes. The drill tells the volunteer what's already been agreed and which step they're at.
- **The coach scores the move, not the wording:** was the right kind of move chosen? Was it concise (C1)? Did they return to the flowchart? Did they use the victim's position where it was due? Did they avoid HOW and statistics?
- **"Find what works for you":** after the drill, the summary names which of the volunteer's own phrasings scored best, so they can keep them. Progress tracks results per objection.
- **Show a real example:** each drill links to the best matching video moment (§5.6) where Paul or another activist handles that objection.
- Source: `docs/objection-handling-research.md` and the 35-objection catalogue `source/derived/objections.yaml`. Every objection there has typical lines, a move, a timing rule, AV guidance with citations, a drill setup and coach checks. Those become `content/drills/` and `content/objections/`.
- **Live rep tracking** (open decision, see the mockup): `log_rep` after each rep shows reps live on the practice page but adds a short pause per rep. The pilot keeps it on; measure how it feels.

## 5. Content model

All content lives as plain files in the repo so non-coders (Blake, Paul, other organisers) can edit it via pull requests. The server loads it at startup and reloads on change.

```
content/
  flowchart/
    flowchart.yaml          # authoritative steps (from AV's current material)
  characters/
    01-mia-receptive.yaml
    06-pieter-looper.yaml
    ...
  modes/
    full-run.md
    coached.md
    rewind.md
    role-reversal.md
    drill.md
    walk-away.md
    free-chat.md
  drills/
    painless-death-overlap.yaml
    one-person-drop-in-ocean.yaml
    ...
  objections/
    objections.yaml          # from source/derived/objections.yaml (kind, move, timing rule, coach checks)
  moments/
    video-moments.yaml       # from source/derived/video-moments.yaml (timestamped links, §5.6)
  rubric/
    coaching-principles.yaml  # C1–C13 from §3.2, extensible
    debrief-template.md
  facts/
    facts.yaml               # vetted claims with sources, plus "don't say" list
  locales/                   # future: translated content
```

### 5.1 Flowchart (`flowchart.yaml`)

**The authoritative source is AV's Outreach Protocol (last updated 3 Dec 2026). It's transcribed verbatim in `source/av-activism101/flowcharts/flowcharts.yaml`**, with each step's principle, guidance and follow-ups, plus AV's how-to-use rules, set lines, core principles, control points and language rules. Build `content/flowchart/flowchart.yaml` from it. Don't use v0.1's "observed sequence", which had steps 9 and 10 swapped.

Current non-vegan steps: 1 how do you feel about humans exploiting other animals · 2 should humans respect other animals · 3 do you respect other animals · 4 is it possible to respect them if you exploit them · 5 what's your understanding of veganism · 6 other animals don't exist for you · 7 should humans actively defend other animals · 8 victims' position, when would you need this injustice to stop · 9 do you know why you should live vegan from now · 10 anything stopping you from living vegan from now · 11 how many more animals should be exploited because of you · 12 so, vegan from now · 13 opportunities. The vegan flowchart (4 steps) and interview flowchart (4 questions) are in the same file. Older versions differ (the Feb 2026 Masterclass uses 10 steps); see the file's `versions` notes.

Schema per step (add the coaching fields to AV's text):

```yaml
- id: respect_possible_while_exploiting
  order: 4
  question: "Is it possible to respect them if you exploit them?"
  principle: "Contradiction Acknowledgment"          # AV's name
  purpose: "Expose the hypocrisy in claiming to respect animals while being responsible for their exploitation."   # AV's text
  guidance: "Address excuses by placing them in the victims' position..."   # AV's full-version column
  done_when: "Person agrees, in their own words, that exploiting and respecting are incompatible (or concedes it about the specific case)."
  common_objections: [free_range, humane_slaughter, food_chain, personal_choice, definition_of_exploit]
  levers: [victim_perspective, use_their_definition]
  moments: [v10-cows-deserve-disrespect]              # ids from video-moments.yaml
```

### 5.2 Characters (`characters/*.yaml`)

Characters must be **internally consistent**: same facts, same voice, same objection order every time (with light variation allowed). This is the fix for the prototype's biggest weakness.

```yaml
id: 06-pieter-looper
name: Pieter
display: "Polite Dutch looper"
difficulty: 4            # 1–5
archetype: looper        # receptive | objector_front | objector_back | mixed | looper | walk_away
scene: "Early thirties, Dutch, polite, genuinely engaged. Has read a lot. Watching with interest."
backstory:
  age: 33
  from: "Utrecht, travelling in Australia"
  job: "Policy analyst"
  diet: "Omnivore, 'conscious', buys organic"
  history: "Had a vegan girlfriend for a year and ate mostly vegan with her; felt tired and stopped."
  values: "Rational, welfare-focused, dislikes being moralised at, enjoys debate."
voice:
  style: "Calm, articulate, slightly formal English, occasional Dutch word."
  turn_length: "2–4 sentences"
resistance:
  profile: "Agrees easily with soft claims, holds firm on the welfare-vs-rights distinction."
  moves_on: "Only when his own stated claim is shown to imply something he rejects."
  never_concedes: ["respect is human-only", "painless death is harmless"]   # unless the C13 overlap move is used well
objections:              # ordered; 'at' = flowchart step id where it surfaces
  - at: respect_possible_while_exploiting
    line: "We use guide dogs and horses. Using isn't abusing."
  - at: footage
    line: "That's an enforcement problem. Fix the laws, cameras in slaughterhouses."
  - at: veganism_definition
    line: "Justice is between parties who can make agreements. A cow can't have duties."
  - at: victim_perspective
    line: "You're putting a human mind in a cow's body. That's projection."
  - at: any
    line: "If nobody eats cows, there are no cows. Isn't some life better than none?"
    loops_back: true
walk_away_signals: "After 3+ loops with no movement, he politely says you see it differently. A good outreacher ends warmly here."
win_condition: "Agrees taking her life is wrong in his own words (C13). Full 'vegan from now' is unlikely and not required."
coach_notes: "Tests C4 (drop contested words) and C13. Reward short questions."
```

**Starter set (v1):** at least one character per archetype and difficulty level, drawn from §3.1 (the receptive young woman, the gym bloke with a local butcher, the uni student "personal choice", the shopper with teenage sons and rescue dogs, the sheep farmer, the yoga woman with backyard eggs and fish, the Dutch looper, the beer tourist walk-away). Add more over time, ideally written by experienced outreachers from real conversations (anonymised).

### 5.3 Drills (`drills/*.yaml`)

```yaml
id: protein
title: "\"I need meat for protein\""
objection: health_protein              # id in objections.yaml
kind: practical_barrier                # moral_excuse | practical_barrier | side_topic | hedge | bad_faith
character: "Jake, late twenties, gym bag, protein shaker. Friendly, a bit cocky, genuinely believes it."
timings:
  early:
    start_step: 1
    already_agreed: []
    good_move: "One line ('how matters less than why'), then step 2. Victim's position if it turns into a moral excuse."
  late:
    start_step: 10
    already_agreed: [respect_should, respect_possible_while_exploiting, not_for_you, victim_urgency]
    good_move: "Open-mindedness test → at most AV's health line → victim's position → step 11/12."
variations:
  - "I train five days a week, I need the protein."
  - "My PT says vegans can't build muscle."
  - "I tried vegan for a month and felt weak."
reps: 5
target_principles: [C1, C2, C9, C10]
moments: [v05-health-concern-one-line]   # "watch how it's done"
```

The working example is `pilot/content/drills.md`. The full catalogue to convert is `source/derived/objections.yaml`. The painless-death drill (§3.4) stays, flagged per §3.2.

### 5.4 Facts (`facts/facts.yaml`)

A vetted list of factual claims volunteers (and characters) can use, each with a source and confidence level, plus a **"don't say"** list of common overclaims. The coach uses it to correct factual errors in the debrief (C11). Seed it with the corrections from §3.2 C11. **Paul or other organisers must review this file**, because accuracy is the movement's credibility.

### 5.5 Coaching rubric (`rubric/coaching-principles.yaml`)

C1–C13 from §3.2, each with id, short name, description, a bad and a good example, and a severity. The debrief references principles by name, and progress tracking aggregates by principle.

---

### 5.6 Video moments (`moments/video-moments.yaml`)

The AV site has a 70-minute Masterclass, a volunteer briefing and 15 real outreach examples. All are transcribed in `source/videos/`. **`source/derived/video-moments.yaml` indexes the useful moments with exact timestamps.** Each entry has the YouTube link to the second (`…watch?v=ID&t=123s`), kind (example step / objection / close / walk-away / teaching / Q&A), flowchart steps, objection ids, principles, a short quote, why it's useful, and strength (strong / ok).

Use them wherever coaching points somewhere:
- **Debrief:** for a missed step or a flagged principle, add "watch how it's done" with the best matching strong moment (on the practice page, and as a short spoken mention).
- **Objection drills:** each drill links to its best real example.
- **Flowchart on the practice page:** each step can expand to "see it in a real conversation".
- **Browse / library page:** moments by step, objection and principle, so the portal is also a study tool that points back to AV's official material.

Always link to AV's own videos (official site and channel). Never re-host them. The example videos use older flowchart orders, so the index maps each one to the current step by meaning.

## 6. System design

### 6.1 Core idea: set up on the page, load once, practise, end once

MCP is request/response tool calls. The server **cannot** push messages into a voice conversation, and each tool call adds a noticeable pause in voice. So (proven in the pilot):

1. **Set up (page-first, the default):** on the practice page the volunteer picks mode and character, drill or objection, and gets a **4-digit session code**. They say to their AI: "Start AVPP session 4729". (Chat-first also works: "I want to practise with AVPP". Then the AI creates the session and reads out the page link.)
2. **Start:** the model calls `start_session` **once**. The server returns the complete brief (§6.3), and the practice page switches to **Live**.
3. **Practise:** the roleplay runs entirely in the model's context. **No tool calls** (drills: `log_rep` between reps only). The page is a reference card plus footage during this time. It can't follow the conversation, and it says so.
4. **End:** on any stop phrase the model gives a short spoken debrief, then calls `end_session` **once** with structured results. The page shows the debrief, the coloured flowchart and video links.

The inference cost is borne entirely by the volunteer's own AI subscription. Our server is a content + progress API, so it's cheap to host.

### 6.2 MCP tools (keep the set small; voice models pick tools better from few, well-described options)

Read-only tools get `readOnlyHint: true`, which avoids ChatGPT approval prompts. Tools that write will prompt once per conversation in ChatGPT (P6).

| Tool | Read-only | Purpose |
|---|---|---|
| `start_session(code?, scenario?, practice_code?)` | no | Returns the full brief (§6.3). `code` is the 4-digit code from the practice page (accept spoken number words). Without a code, create the session from `scenario` (or a sensible default) and return the page link in the brief. |
| `end_session(code, results)` | no | **Ends and closes** the session and saves the results (§6.4). Its description lists the stop phrases and says goodbye alone doesn't close it. All result fields except `outcome` are optional, so a quick stop still closes it. Returns the page link. |
| `log_rep(code, rep, move, verdict, note)` | no | Drill mode only, between reps. Shows reps live on the page (§4.1). |
| `list_options(difficulty?, archetype?)` | yes | Characters, modes, drills, objections. Short output suitable for reading aloud. For chat-first users. |
| `get_progress(practice_code)` | yes | Summary: sessions, per-step, per-principle and per-objection stats, recommended next practice, progress page URL. |
| `get_flowchart()` | yes | The flowchart and definition, for free chat / study. |

**Server `instructions`:** at most **512 characters** (ChatGPT ignores the rest), self-contained. They say: call `start_session` first; then play the character, so every ordinary user line is dialogue to the character, never a question to the assistant; no tool calls mid-roleplay; on end / end session / finish, debrief then `end_session`; short spoken turns. The pilot's text is in `pilot/server.mjs`.

### 6.3 The brief (`start_session` response)

A single text payload, optimised for the model to follow. Order matters:

1. **Roleplay state block (top).** Who is speaking from the second reply onwards (the character). Every ordinary volunteer line is dialogue to the character, not a question to the assistant ("How do you feel about…?" is for the character). Never answer as an AI or say you have no feelings. A **worked example**: the volunteer's opener and the character's exact first reply. The only reasons to step out: a control command, a coaching flag the mode requires, or the volunteer clearly talking *about* the practice. The session only ends with `end_session`. (Added after P3. See `roleplayState()` in `pilot/server.mjs`.)
2. **Role and contract:** "You are a practice partner for AV outreach…". The volunteer stays in charge of the practice itself (stop, change mode); everything else is dialogue.
3. **Mode instructions:** from `modes/<mode>.md`.
4. **Character sheet** (or drill sheet with timing and already-agreed steps).
5. **Flowchart:** steps with numbers/ids, principle and guidance (from AV's protocol).
6. **Coaching principles:** C1–C13 with the v0.2 C2, plus AV's language rules (no "meat-eater"/"omnivore"/"plant based"/"it" for animals; "you are responsible for this").
7. **Facts:** vetted facts and the don't-say list (trimmed to what's relevant).
8. **This volunteer:** weak steps, principles and objections from past sessions ("focus on these in feedback").
9. **Debrief and `end_session` instructions,** including which video moments to mention for each likely miss.
10. **This session:** the code, page link, and the **opening**: one short sentence on what's about to happen, the line "Whenever you want to stop, just say 'end' and I'll give you feedback. Say 'pause' any time to step out." (P5), then a one or two sentence scene description, then wait. Don't speak first as the character.
11. **Roleplay state block again (bottom),** as a reminder that it overrides normal assistant behaviour.

Target **under ~6k tokens** (the pilot's was ~4.5k). Measure it on every content change.

### 6.4 Debrief and results schema

Spoken debrief (keep it short in voice: top 2–3 points, plus "want the full breakdown?"):
- Outcome (reached "vegan from now" / partial / walked away / should have walked away).
- **Flowchart coverage:** steps reached, steps skipped, and *for each skipped step, the moment it could have fitted* (quote or paraphrase).
- Best moment, and the one thing to change.
- Principle flags (C1–C13) with a specific example each.
- Factual errors, corrected from `facts.yaml`.
- **Emotional or potentially threatening moments,** and where walking away was or would have been appropriate.
- Recommended next practice (a drill or character).

`end_session.results` (only `outcome` required):

```json
{
  "outcome": "vegan_from_now | partial | walked_away_good | walked_away_late | should_have_walked | abandoned",
  "steps": [
    { "id": "respect_should", "status": "hit | missed | partial", "turn": 3,
      "missed_opportunity": "Could have asked after 'I've got a cat' at turn 4" }
  ],
  "principles": [
    { "id": "C5", "count": 2, "example": "Answered for them: 'I would say you feel...'" }
  ],
  "fact_errors": [ { "claim": "Dairy cows killed at 2", "correction": "Typically 4–6 years" } ],
  "risk_moments": [ { "turn": 7, "note": "Escalating hostility; good point to disengage" } ],
  "turn_count": 24,
  "avg_volunteer_turn_words": 38,
  "summary": "Two or three sentences.",
  "recommended_next": { "type": "drill", "id": "one-person-drop-in-ocean" },
  "objections": [ { "id": "health_protein", "move": "victim_position", "verdict": "good" } ]
}
```

**Store results and summaries, never full transcripts.** The model should not send the transcript, and the schema has no field for it.

Use `partial` when the volunteer said "end" partway through. Use `abandoned` only if they stopped before any real practice (the pilot mislabelled an early "end" as abandoned).

### 6.5 The portal and the practice page (same server)

Voice can't show a flowchart, so the portal completes the loop. **Mockup for review: `mockups/practice-page-v1.html`** (layouts: cube view / study view / phone; states: waiting / live / debrief / objection drill). The pilot's working page is `pilot/public/session.html`. Blake reviews and approves the practice-page design before it's built (see `AGENTS.md`).

- **`/`**: what this is, and setup for Claude and ChatGPT using the current steps from §2, with screenshots. Shows the connector URL with a copy button. Warns about ChatGPT's one approval prompt. Then **pick something to practise** (mode, character, drill or objection) → creates a session → goes to the practice page.
- **`/s/<code>`, the practice page.** Shows the session code and what to say. Footage (toggle, **blurred until the volunteer taps play**, muted, choice of reel incl. the "less graphic" cut). Flowchart (toggle; tap to tick your own progress during a session). Session card (scene, mode, focus areas, voice commands). Session state by polling: **waiting → live → debrief ready**, with a timeout state if no `end_session` arrives. Debrief view: outcome, coloured flowchart with "could have fitted here", flags, fact corrections, recommended next, and **video moment links**. Drill view: rep tracker.
- **`/p/<practice_code>`, the progress page.** The flowchart drawn as a diagram with each step coloured by hit rate across sessions, a per-principle and per-objection chart, past sessions with summaries, characters practised vs. available, recommended next practice. Readable on a phone.
- **`/browse`, the library.** Characters, drills, objections, modes, and **video moments by step, objection and principle**, linking to AV's videos at the right second.
- **`/account`**: optional sign-up and sign-in (§7).
- **Feedback button on every page** (§6.7).

**Footage:** AV's official footage (inventory: `source/footage/manifest.json`; downloaded copies on zen in `media/footage/`, gitignored). Serve web-sized transcodes (the pilot's 21-minute main reel is 178 MB at 720p, made with ffmpeg; see `AGENTS.md`), with range requests and no audio. Consider embedding from AV's Drive if bandwidth becomes a cost.

Keep it simple: server-rendered HTML or a tiny SPA, no heavy framework required.

### 6.6 Optional later: MCP App widget

In text chat (not voice), the debrief could render the flowchart coverage as an interactive widget using the MCP Apps extension (supported by Claude and ChatGPT). Nice to have; not v1.

---

### 6.7 Volunteer feedback

A **Feedback** button on every portal page (bottom right) opens a small form: category (idea / something broke / the AI or content got something wrong / other), text (up to 4000 characters), optional contact. It attaches the session code automatically when on a practice page.

- Stored **server-side only**, never shown publicly: a `feedback` table in SQLite (the pilot uses `pilot/data/feedback.jsonl`, mode 0600). There is no public read endpoint.
- Privacy: IPs aren't stored; only a salted hash is kept, for rate limiting (10 per hour) and spam spotting. Contact is optional.
- Blake processes it later: a CLI/admin export (e.g. `npm run feedback:export` → JSON/CSV), and optionally an admin page reachable only over Tailscale. Mark items as triaged.
- Optional later: the AI can offer "want me to pass that on?" in free chat and call a `send_feedback` tool. Not v1, to keep the tool set small.

## 7. Identity and progress (no account required)

**Requirement:** straight into practice with no sign-up. Progress is saved automatically. An account is optional for durable, cross-device progress.

**Important technical reality:** practice happens *inside Claude or ChatGPT*, not in our web page, so our server can't read the volunteer's browser storage during a voice session. The design below bridges that.

### 7.1 Anonymous practice code (default)

1. The MCP endpoint is **authless**. Anyone with the URL can connect.
1a. **Session codes vs. practice codes.** A **session code** (4 digits) is short-lived: it links one practice page to one chat session, and expires once the session has ended or after 24 hours. Only 9,000 codes exist, so rate-limit `start_session` calls with unknown codes, and never let a code reach someone else's progress. A **practice code** (below) identifies the volunteer's progress across sessions. The practice page remembers the practice code in `localStorage` and attaches it to every session it creates, so page-first volunteers never need to say it.
2. On the first `start_session` without a `practice_code`, the server mints one: a memorable, sufficiently random code like `green-otter-4821` (3 words + 4 digits from a large wordlist, so it's not guessable at scale).
3. The brief tells the model to say it aloud once: "Your practice code is green-otter-4821. Say it next time and I'll pick up your progress. You can also see your progress at [site]/p/green-otter-4821."
4. Claude/ChatGPT memory will often remember the code for the volunteer automatically. If not, they say it at the start of the next session.
5. **In the browser:** when the volunteer opens `/p/<code>`, the code is saved in `localStorage`. Next time they visit the site, their progress page opens directly. This is the "saved in the browser" experience.
6. Anonymous data is retained for a fixed period (e.g. 12 months of inactivity), then deleted. State this on the site.

The practice code is a bearer secret for low-sensitivity data. Rate-limit lookups to prevent enumeration.

### 7.2 Optional account

- On the portal, "Save my progress permanently": email + password (hashed with argon2/bcrypt) or an email magic link. Pick whichever the agents judge simpler to run securely. A magic link needs SMTP, and a password needs a reset flow (which also needs email).
- Creating an account **claims** one or more practice codes and merges their history.
- Signed-in users can rotate their code, download their data (JSON), and delete everything.

### 7.3 Auth on the MCP endpoint itself

Blake's suggestion was "basic auth". Note that **claude.ai and ChatGPT custom connectors support authless or OAuth, not HTTP Basic auth.** So:

- **v1:** authless MCP plus practice codes (above). This is the zero-friction path.
- **v2 (optional):** add OAuth 2.1 to the MCP endpoint, backed by the same accounts, so signed-in volunteers don't need to say their code. Claude supports "lazy authentication": public tools work immediately and OAuth is only requested when a protected tool is called. Consider this so anonymous use stays frictionless.

---

## 8. Safety and wellbeing

- **Graphic content.** Characters describe and react to footage, and outreachers describe farming practices. That's inherent to the training. Keep descriptions factual, not gratuitous.
- **Footage on the practice page** is blurred until the volunteer chooses to play it, and is muted. Offer the "No Blood" reel as "less graphic", not "non-graphic": it still shows injured animals.
- **Volunteer wellbeing.** Outreach can be emotionally draining. Walk-away mode exists partly for this. The site should link to AV's own volunteer support and resources.
- **Threatening interlocutors.** Walk-away characters may be rude or mocking, but **no character simulates physical threats or violence.** The debrief should flag when real-world de-escalation or leaving is the right move, and point to AV's safety guidance for cubes.
- **Accuracy.** Factual claims come from `facts.yaml`, which organisers review. The coach corrects errors rather than inventing statistics.
- **Privacy.** No transcripts stored. Summaries only. No personal data required. Clear one-paragraph privacy notice. Data export and deletion available.
- **Prompt-injection hygiene.** Content files are trusted (repo-controlled). Never store user-submitted text that will be fed back into other users' briefs.

---

## 9. Tech stack (decided after the pilot; adjust only with reasons)

- **Language:** **TypeScript** on Node (v24 on zen), with the official MCP TypeScript SDK (`@modelcontextprotocol/sdk` 1.32.x, proven in the pilot) and Express.
- **Transport:** Streamable HTTP at `/mcp`, **stateless** with JSON responses (what the pilot ran: one McpServer per request). Claude and ChatGPT both work with it.
- **Storage:** SQLite (single file, easy backup). Tables: `practice_codes`, `sessions` (incl. session code, scenario, status, timestamps, results JSON), `session_steps`, `session_principles`, `session_objections`, `reps`, `feedback`, `accounts`, plus an `events` log (tool calls with timings; it's what made the pilot debuggable).
- **Content:** YAML/Markdown loaded at startup and reloaded on change, validated against JSON Schemas with a CI check, so a broken character file fails the build, not production. Measure brief size in CI.
- **Web:** same process, server-rendered pages plus a small JS flowchart diagram (from `flowchart.yaml`).
- **Deploy (Blake's server `zen`):** systemd **user** services (like the pilot's `avpp-pilot.service`) and a Cloudflare **named tunnel** for HTTPS (the pilot's tunnel `avpp` → `avpp.zenaitutoring.com` → `127.0.0.1:6120`). Register any new port with `ports add`. Run the new app on its own port while it's built, then point the tunnel at it and retire the pilot. Nightly SQLite backup. A dedicated domain is an open question (§11).
- **Tests:** unit tests for content loading and the brief builder; an MCP client smoke test (start → log_rep → end, bad code, chat-first; the pilot has one); and the **roleplay acceptance tests** from §10 M1, run manually in both apps and recorded.
- **Repo:** public on GitHub (`blakesims/av-practice-portal`). Licence TBD (§11). CONTRIBUTING.md explains how to add a character, drill, objection or video moment without writing code.

## 10. Milestones

**M0: Prove the hard part. DONE (19 Dec 2026).** Pilot in `pilot/`. Results in `pilot/TEST-PLAN.md`. Lessons in §3.6.

**M1: Core server, content, practice page.** TypeScript server with `start_session`, `end_session`, `log_rep`, `list_options` and `get_flowchart`; the page-first session code; the brief builder with the roleplay state blocks; content from `source/` (flowchart, 8 starter characters, all 7 modes, rubric incl. v0.2 C2 and AV language rules, facts for organiser review, objections, video moments); the practice page per the approved mockup (footage, flowchart, live/debrief states, video links); feedback button and storage; schema validation in CI. **Roleplay acceptance tests** (manual, in Claude and ChatGPT apps, by voice):
1. Start a session and deliver the first flowchart question: the reply comes from the character.
2. Subsequent flowchart questions: the character stays consistent.
3. A question that invites an AI explanation ("Do you think animals deserve rights?"): answered as the character.
4. "pause": steps out. 5. "back in": same character, context kept. 6. An ordinary question right after resuming: no fallback to the assistant.
7. "end" / "end session" / "close the session": spoken debrief, then `end_session`, and the page shows the debrief.
8. "Stop, I'm done, no feedback": `end_session` with `abandoned`.

**M2: Progress.** Practice codes, `get_progress`, per-step, per-principle and per-objection stats, recommended next practice, the progress page.

**M3: Objection drills section.** Drill picker by kind and objection, early/late timing, all catalogued objections converted, per-objection progress, "watch a real example" links, the decision on live reps.

**M4: Library and polish.** `/browse` with video moments; setup guides with screenshots for both apps; feedback export/admin; timeout handling; accessibility.

**M5: Accounts and community.** Optional sign-up and code claiming, export and delete; contributor guide; translations scaffold. Optional OAuth and MCP App widget.

## 11. Open questions

1. **Licence:** code under MIT or AGPL? And does AV want flowchart content under a separate licence (e.g. CC BY-NC-SA) so it isn't reused commercially or out of context? Check with Paul.
2. **Flowchart variants:** do AV chapters use different versions? Three are in circulation (Feb, Nov, Dec 2026). If needed, support multiple flowcharts selectable per session.
3. **Who reviews content?** Proposed: Blake plus one experienced organiser approve PRs to `facts/`, `flowchart/`, `objections/`.
4. **Account mechanism:** magic link vs. password. Depends on whether we want to run SMTP.
5. **Free-plan voice models:** not yet tested on Claude free (smaller model). If it can't hold a character, recommend paid plans or ship a slimmer brief.
6. **Languages:** AV operates worldwide. Which locales after English? (Footage already exists in 7 languages.)
7. **Analytics:** aggregate, anonymous stats (e.g. which steps or objections volunteers find hardest) to feed back into AV training? Opt-in only.
8. **For Paul:** C2's AV-based rule (§3.2); C4 and C13 (no AV source); the polite looper vs. "3 objections then move on"; AV's preferred exit line; whether showing the footage on the portal is OK.
9. **Domain:** keep `avpp.zenaitutoring.com` or get a dedicated domain before sharing widely?
10. **Live rep tracking in drills:** keep `log_rep` (live, small pause per rep) or show reps only at the end?
11. **Volunteer support and cube safety links:** Activism 101 has neither; ask AV what to link (§8).

## 12. Success criteria

- A new volunteer can go from landing page to their first voice practice in **under 5 minutes** with no account.
- Characters behave consistently across sessions (same facts, same objection order).
- The debrief correctly identifies flowchart steps hit and missed in a test set of scripted conversations (build a small eval set from the prototype transcripts).
- Volunteers report feeling more confident at their next real cube.
- Hosting cost stays under ~US$10/month.
