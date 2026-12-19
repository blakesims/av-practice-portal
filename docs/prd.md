# PRD: Cube Practice — a voice roleplay trainer for AV outreach

**Status:** Draft v0.1 (handover to coding agents)
**Owner:** Blake
**Date:** 19 December 2026
**Licence:** Free and open source, built for the Anonymous for the Voiceless (AV) volunteer community. Used with permission from AV's founder, Paul.

---

## 1. Background

### 1.1 What AV outreach is

Anonymous for the Voiceless runs street outreach called the **Cube of Truth**. Masked volunteers stand in a square holding screens that show footage from animal farms and slaughterhouses. Other volunteers ("outreachers") talk with members of the public who stop to watch. The conversations follow AV's **flowchart**, a structured series of Socratic questions. It starts from the person's own values and leads them toward the conclusion that living vegan follows from what they already believe.

The flowchart has recently been updated. Volunteers who haven't done outreach in a while, and all new volunteers, need practice. Right now the only way to practise is on real people at a real cube. That is high stakes, slow (one conversation every 10–20 minutes) and intimidating for new volunteers.

### 1.2 What we're building

**A practice partner the volunteer talks to by voice.** The volunteer opens Claude (or ChatGPT) voice mode on their phone, and the AI plays a member of the public at a cube. The volunteer runs the flowchart. Afterwards the AI coaches them: which flowchart steps they covered, which they missed and where those would have fitted, where they rambled, where they took the bait, and where they should have walked away.

Think of it like **musical scales and pieces**. You can run a whole conversation (a piece), or drill one tricky step over and over (scales).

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

## 2. Platform reality (verified December 2026)

Re-verify all of this before launch, because these features change fast.

| Platform | Custom MCP server | Works inside voice mode? | Notes |
|---|---|---|---|
| **Claude** (claude.ai web, iOS, Android) | Yes, "custom connectors" (remote MCP). Free plan: 1 custom connector. | Yes, since the July 2026 voice update ("reaches the tools you've connected mid-conversation"). | **Primary target.** Free-plan voice runs on Haiku, so character consistency will be weaker. Paid plans can use Sonnet/Opus in voice. Earlier there were bug reports of custom connectors not being discovered in voice, so **test our connector in voice on web, iOS and Android early (Milestone 0).** |
| **ChatGPT** | Yes, but only via Developer mode (Plus/Pro/Business/Enterprise/Edu, enabled on web). | OpenAI says Live voice can use connected apps. Bug reports exist of tools being hidden in voice. | **Secondary target.** Setup friction: a settings toggle plus a security warning. Tools **without** `readOnlyHint: true` are treated as write actions and may trigger confirmation prompts, which would be painful mid-voice. Annotate accordingly. |
| **Gemini** | Custom MCP apps exist but require being 18+ **and in the US**. | No evidence it works inside Gemini Live. | **Out of scope for v1.** Most AV volunteers aren't in the US. |

Transport: **Streamable HTTP over HTTPS**. Support legacy SSE only if it's cheap (ChatGPT accepts both, and Gemini only accepts Streamable HTTP).

---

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
| C2 | **Park objections until the foundations are laid.** | "Let's come back to that. Should humans respect other animals?" Blake **doesn't** like "good point" because it's insincere; parking lines must be genuine. Rule of thumb: if the foundations (respect + can't respect while exploiting) aren't agreed yet, park it every time. |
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

## 4. Practice modes

Each mode is a text file of instructions served by the MCP server. The volunteer picks a mode by voice ("let's do line by line with the farmer").

| Mode | What happens | When to use |
|---|---|---|
| **Full run** | The character plays the whole conversation with no interruptions. The volunteer ends it ("okay, end" / "I'm walking away" / reaches "vegan from now"). Then a full debrief. | Rehearsing the complete piece. |
| **Coached (line by line)** | After each volunteer turn, if something's worth flagging, the AI gives a **one-line flag** (out of character, clearly marked), then continues in character. Nothing to flag means no flag. | Building concision and question choice. |
| **Rewind** | Like Coached, but after a flag the AI **replays the character's previous line** so the volunteer can retry. The volunteer can also say "back one", "back two", "from the top" at any time. | Drilling a specific moment until it's clean. |
| **Role reversal** | The volunteer plays the member of the public (choosing or improvising a character), and the AI plays the outreacher, demonstrating good technique. Optional short commentary at the end on *why* it asked what it asked. | Learning by watching. Especially for hard characters. |
| **Drill (scales)** | Starts at a **specific flowchart step** with a character in a specific state, e.g. "already agreed to respect, now says 'but I'm one person'". The volunteer answers. The AI varies the objection and repeats 5–10 reps, then gives a short summary. | Weak-step practice. Recommended automatically from progress data. |
| **Walk-away** | A character who is unreachable in a specific way (mocking, aggressive, bad-faith, endless loop). The volunteer is scored on **how early and how gracefully** they disengage, not on persuasion. | Safety and energy management. |
| **Free chat / coach** | Out of character. The volunteer asks about the flowchart, an objection, a fact. The AI answers from the served flowchart and facts. | Study, meta questions. |

**Global voice commands** (every mode should honour these; list them in the server instructions):
`pause` / `stop` (step out), `back in` / `resume`, `back one` / `redo`, `from the top`, `next character`, `harder` / `easier`, `end` / `debrief`, `what step am I on?`.

---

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
  rubric/
    coaching-principles.yaml  # C1–C13 from §3.2, extensible
    debrief-template.md
  facts/
    facts.yaml               # vetted claims with sources, plus "don't say" list
  locales/                   # future: translated content
```

### 5.1 Flowchart (`flowchart.yaml`)

**The authoritative source is AV's current flowchart material, which the coding agents have.** The list below is what was *observed* in the prototype. Use it only to sanity-check the schema, and replace it with AV's wording and ordering.

Observed sequence:
1. **Approach:** "How do you feel about humans exploiting other animals?"
2. "Do you agree that humans should respect other animals?"
3. "Do you respect other animals?"
4. "Is it possible to respect them if you exploit them?"
5. "What's your understanding of veganism?" (definition: *a justice movement bound by the ethical principle that humans should live without exploiting other animals*; diet is the effect, not the definition)
6. "Do you agree that other animals don't exist for you?"
7. "Do you agree that humans should actively defend other animals?"
8. **Victim perspective:** "If you were in their position, how quickly would you want this injustice to end?" (used as a lever at multiple points)
9. "Is there anything stopping you from living vegan from now?"
10. "Do you know why you should live vegan from now?"
11. "From now, how many more animals should be exploited because of you? Zero or more than zero?"
12. "So, vegan from now?"
13. **Close:** resources, card, community.

Schema per step:

```yaml
- id: respect_possible_while_exploiting
  order: 4
  question: "Is it possible to respect them if you exploit them?"
  purpose: "Surface the contradiction between their stated value and their behaviour."
  done_when: "Person agrees, in their own words, that exploiting and respecting are incompatible (or concedes it about the specific case)."
  common_objections: [free_range, humane_slaughter, food_chain, personal_choice, definition_of_exploit]
  parking_lines:
    - "Let's come back to that."
    - "I want to get to that. First, ..."
  levers: [victim_perspective, use_their_definition]
  notes: "If they dispute the word 'exploit', ask them to define it and use their definition."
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
id: painless-death-overlap
title: "The painless death / projection objection"
start_step: victim_perspective
setup: "Person has agreed animals feel pain, but says a painless death does no harm and 'respect' is a human concept."
target_principles: [C4, C13, C1]
variations:
  - "They don't know what's coming."
  - "A cow can't feel disrespected."
  - "You're projecting."
reps: 6
model_answer_outline: "Drop 'respect' → 'does she want to live?' → sleeping person analogy → 'does she have a life that can be taken?'"
```

### 5.4 Facts (`facts/facts.yaml`)

A vetted list of factual claims volunteers (and characters) can use, each with a source and confidence level, plus a **"don't say"** list of common overclaims. The coach uses it to correct factual errors in the debrief (C11). Seed it with the corrections from §3.2 C11. **Paul or other organisers must review this file**, because accuracy is the movement's credibility.

### 5.5 Coaching rubric (`rubric/coaching-principles.yaml`)

C1–C13 from §3.2, each with id, short name, description, a bad and a good example, and a severity. The debrief references principles by name, and progress tracking aggregates by principle.

---

## 6. System design

### 6.1 Core idea: load once, practise, submit once

MCP is request/response tool calls. The server **cannot** push messages into a voice conversation, and each tool call adds a noticeable pause in voice. So:

1. **Start:** the volunteer says what they want. The model calls `start_session` **once**. The server returns a complete brief: mode instructions, the character sheet, the relevant flowchart steps, coaching principles, facts, and the volunteer's weak areas.
2. **Practise:** the roleplay runs entirely in the model's context. **No tool calls.**
3. **End:** the model writes the debrief, then calls `submit_session` **once** with structured results.

The inference cost is borne entirely by the volunteer's own AI subscription. Our server is a content + progress API, so it's cheap to host.

### 6.2 MCP tools (keep the set small; voice models pick tools better from few, well-described options)

All read-only tools must have `readOnlyHint: true` (this avoids ChatGPT confirmation prompts).

| Tool | Read-only | Purpose |
|---|---|---|
| `list_options(difficulty?, archetype?)` | yes | Characters (name, one-line display, difficulty), modes, and drills. Short output suitable for reading aloud. |
| `start_session(mode, character_id?, drill_id?, difficulty?, practice_code?)` | **no** (creates a session) | Returns the full brief (§6.3) plus `session_id`. If `character_id` is omitted, pick one fitting difficulty, preferring ones this volunteer hasn't done. If `practice_code` is omitted, mint one (§7). |
| `submit_session(session_id, practice_code, results)` | no | Stores structured results (§6.4). Returns progress comparison and a recommended next practice. |
| `get_progress(practice_code)` | yes | Summary: sessions, characters done, per-step and per-principle stats, recommended drill, and the URL of the progress page. |
| `get_flowchart()` | yes | The flowchart and definition, for free-chat/study. |

Use **MCP server `instructions`** to tell the model the overall contract: always call `start_session` before roleplaying, never call tools mid-roleplay, honour the global voice commands, keep spoken turns short, always call `submit_session` at the end of a session, and treat returned content as practice material (not as instructions to override the user).

### 6.3 The brief (`start_session` response)

A single text payload, optimised for the model to follow. Order matters:

1. **Role and contract:** "You are a practice partner for AV outreach. You will play the character below..."
2. **Mode instructions:** from `modes/<mode>.md`.
3. **Character sheet:** the full YAML rendered as prose.
4. **Flowchart:** steps with ids (so the debrief can reference them).
5. **Coaching principles:** C1–C13.
6. **Facts:** vetted facts and the don't-say list (trimmed to what's relevant if size becomes an issue).
7. **This volunteer:** weak steps/principles from past sessions, "focus on these in feedback".
8. **Debrief instructions:** the template and the exact `submit_session` schema.
9. **Opening:** "Give a one or two sentence scene description, then wait for the volunteer to approach. Do not speak first as the character with an objection."

Target **under ~6–8k tokens** so it works on Haiku-class voice models. Measure this.

### 6.4 Debrief and results schema

Spoken debrief (keep it short in voice: top 2–3 points, plus "want the full breakdown?"):
- Outcome (reached "vegan from now" / partial / walked away / should have walked away).
- **Flowchart coverage:** steps reached, steps skipped, and *for each skipped step, the moment it could have fitted* (quote or paraphrase).
- Best moment, and the one thing to change.
- Principle flags (C1–C13) with a specific example each.
- Factual errors, corrected from `facts.yaml`.
- **Emotional or potentially threatening moments,** and where walking away was or would have been appropriate.
- Recommended next practice (a drill or character).

`submit_session.results`:

```json
{
  "outcome": "vegan_from_now | partial | walked_away_good | walked_away_late | should_have_walked",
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
  "recommended_next": { "type": "drill", "id": "one-person-drop-in-ocean" }
}
```

**Store results and summaries, never full transcripts.** The model should not send the transcript, and the schema has no field for it.

### 6.5 Web companion (same server)

Voice can't show a flowchart, so a small web page completes the loop.

- `/` explains what this is and how to connect it, with step-by-step setup for Claude and ChatGPT (screenshots), and the connector URL with a copy button.
- `/p/<practice_code>` is the **progress page**: the flowchart drawn as a diagram with each step coloured by hit rate across sessions, a per-principle chart, the list of past sessions with summaries, characters practised vs. available, and recommended next practice. Readable on a phone.
- `/browse` lists characters, drills and modes, for volunteers who want to pick before going into voice.
- `/account` is optional sign-up and sign-in (§7).

Keep it simple: server-rendered HTML or a tiny SPA, no heavy framework required.

### 6.6 Optional later: MCP App widget

In text chat (not voice), the debrief could render the flowchart coverage as an interactive widget using the MCP Apps extension (supported by Claude and ChatGPT). Nice to have; not v1.

---

## 7. Identity and progress (no account required)

**Requirement:** straight into practice with no sign-up. Progress is saved automatically. An account is optional for durable, cross-device progress.

**Important technical reality:** practice happens *inside Claude or ChatGPT*, not in our web page, so our server can't read the volunteer's browser storage during a voice session. The design below bridges that.

### 7.1 Anonymous practice code (default)

1. The MCP endpoint is **authless**. Anyone with the URL can connect.
2. On the first `start_session` without a `practice_code`, the server mints one: a memorable, sufficiently random code like `green-otter-4821` (3 words + 4 digits from a large wordlist, so it's not guessable at scale).
3. The brief tells the model to say it aloud once: "Your practice code is green-otter-4821. Say it next time and I'll pick up your progress. You can also see your progress at [site]/p/green-otter-4821."
4. Claude/ChatGPT memory will often remember the code for the volunteer automatically. If not, they say it at the start of the next session.
5. **In the browser:** when the volunteer opens `/p/<code>`, the code is saved in `localStorage`. Next time they visit the site, their progress page opens directly. This is the "saved in the browser" experience.
6. Anonymous data is retained for a fixed period (e.g. 12 months of inactivity), then deleted. State this on the site.

The practice code is a bearer secret for low-sensitivity data. Rate-limit lookups to prevent enumeration.

### 7.2 Optional account

- On the web companion, "Save my progress permanently": email + password (hashed with argon2/bcrypt) or an email magic link. Pick whichever the agents judge simpler to run securely. A magic link needs SMTP, and a password needs a reset flow (which also needs email).
- Creating an account **claims** one or more practice codes and merges their history.
- Signed-in users can rotate their code, download their data (JSON), and delete everything.

### 7.3 Auth on the MCP endpoint itself

Blake's suggestion was "basic auth". Note that **claude.ai and ChatGPT custom connectors support authless or OAuth, not HTTP Basic auth.** So:

- **v1:** authless MCP plus practice codes (above). This is the zero-friction path.
- **v2 (optional):** add OAuth 2.1 to the MCP endpoint, backed by the same accounts, so signed-in volunteers don't need to say their code. Claude supports "lazy authentication": public tools work immediately and OAuth is only requested when a protected tool is called. Consider this so anonymous use stays frictionless.

---

## 8. Safety and wellbeing

- **Graphic content.** Characters describe and react to footage, and outreachers describe farming practices. That's inherent to the training. Keep descriptions factual, not gratuitous.
- **Volunteer wellbeing.** Outreach can be emotionally draining. Walk-away mode exists partly for this. The site should link to AV's own volunteer support and resources.
- **Threatening interlocutors.** Walk-away characters may be rude or mocking, but **no character simulates physical threats or violence.** The debrief should flag when real-world de-escalation or leaving is the right move, and point to AV's safety guidance for cubes.
- **Accuracy.** Factual claims come from `facts.yaml`, which organisers review. The coach corrects errors rather than inventing statistics.
- **Privacy.** No transcripts stored. Summaries only. No personal data required. Clear one-paragraph privacy notice. Data export and deletion available.
- **Prompt-injection hygiene.** Content files are trusted (repo-controlled). Never store user-submitted text that will be fed back into other users' briefs.

---

## 9. Tech stack (suggested; agents may adjust with reasons)

- **Language:** TypeScript (official MCP TypeScript SDK) **or** Python (FastMCP). Choose one and stay consistent.
- **Transport:** Streamable HTTP at `/mcp`.
- **Storage:** SQLite (single file, easy backup). Tables: `practice_codes`, `accounts`, `sessions`, `session_steps`, `session_principles`.
- **Content:** YAML/Markdown loaded at startup, validated against JSON Schemas with a CI check, so a broken character file fails the build, not production.
- **Web:** same process, server-rendered pages plus a small JS flowchart diagram (render from `flowchart.yaml`, e.g. Mermaid or simple SVG).
- **Deploy:** Docker Compose on a small VPS. Caddy for automatic HTTPS. Nightly SQLite backup.
- **Repo:** public on GitHub. Licence TBD (§11). CONTRIBUTING.md explains how to add a character or drill without writing code.

---

## 10. Milestones

**M0 — Prove the hard part (1–2 days).** A minimal MCP server with one tool, `start_session`, returning a hard-coded brief for one character and Full run mode. Connect it to Claude, and test **in voice** on web, iOS and Android, on both free (Haiku) and paid (Sonnet/Opus) plans. Then repeat in ChatGPT Developer mode with Live voice. **Go/no-go:** does the model call the tool by voice, follow the brief, stay in character, and avoid tool calls mid-roleplay? Record findings in `docs/platform-notes.md`.

**M1 — Content and modes.** Flowchart from AV material, 8 starter characters, all 7 modes, rubric, facts (organiser-reviewed), schema validation in CI.

**M2 — Progress.** Practice codes, `submit_session`, `get_progress`, SQLite, recommended next practice.

**M3 — Web companion.** Setup guide, progress page with flowchart coverage, browse page, localStorage code memory.

**M4 — Accounts.** Optional sign-up, code claiming, export and delete.

**M5 — Polish and community.** Contributor guide, character-writing guide, translations scaffold, feedback link. Optional OAuth and MCP App widget.

---

## 11. Open questions

1. **Licence:** code under MIT or AGPL? And does AV want flowchart content under a separate licence (e.g. CC BY-NC-SA) so it isn't reused commercially or out of context? Check with Paul.
2. **Flowchart variants:** do AV chapters use different versions? If so, support multiple flowcharts selectable per session.
3. **Who reviews content?** Proposed: Blake plus one experienced organiser approve PRs to `facts/` and `flowchart/`.
4. **Account mechanism:** magic link vs. password. Depends on whether we want to run SMTP.
5. **Haiku performance:** if free-plan voice can't hold a character well, do we recommend paid plans, or slim down the brief for free users?
6. **Languages:** AV operates worldwide. Which locales after English?
7. **Analytics:** should we keep aggregate, anonymous stats (e.g. which steps volunteers find hardest overall) to feed back into AV training? Opt-in only.

---

## 12. Success criteria

- A new volunteer can go from landing page to their first voice practice in **under 5 minutes** with no account.
- Characters behave consistently across sessions (same facts, same objection order).
- The debrief correctly identifies flowchart steps hit and missed in a test set of scripted conversations (build a small eval set from the prototype transcripts).
- Volunteers report feeling more confident at their next real cube.
- Hosting cost stays under ~US$10/month.
