# Worklog, 19 Dec 2026: M1 built, switched live, first two voice runs

Handover for the next agent. Read `AGENTS.md` first; this note covers what happened in the session and what's open.

## Where things stand

- **M1 is live** at https://avpp.zenaitutoring.com (also avpp-next), service `avpp-app`, port 6121. Blake asked for the switch so his existing connector uses it.
- **The pilot** (`avpp-pilot`, port 6120) still runs but gets no traffic. Roll back by pointing the hostname at 6120 in `~/.cloudflared/config-avpp.yml` (backup: `config-avpp.yml.bak-pre-switch`), then `systemctl --user restart cloudflared-avpp`. Stop the pilot once Blake approves.
- **Checks:** `cd app && npm run ci` runs the content check, the type check and 28 tests, and all pass. The content check builds 138 briefs; the largest is about 6,409 tokens (free chat), with a hard limit of 6,500, and 31 are over 6,000.
- **Commits** (all on `main`, all pushed):
  - 50f8bda to cd4d848: the M1 build (skeleton, content, server, pages, update pipeline, checklist).
  - 7d6e2a6: objection mix.
  - a4d2204: practise a section, saved redos, flag control, asset cache fix.
  - 713f89b: fixes from the objection-mix run.

## What Blake asked for this session, and what was done

1. **Build M1, with AV's material easy to update.**
   - AV's wording is read straight from `source/`. Our coaching layer is keyed by step id.
   - `scripts/update-av-content.sh` runs headless Claude Code with `scripts/update-av-content.prompt.md` on a new branch.
   - The update script hasn't been run for real yet, because AV has published nothing new.
2. **Objection mix (his request).**
   - One person, Sam, raises the 16 commonest objections (`content/objection-mix.yaml`) in a new random order each session.
   - "Redo" repeats one; "redo the protein one" goes back to an earlier one.
   - Single-objection drills remain.
3. **Practise a section (his "practise one bar of music" idea).**
   - Mode `seam`: any character, steps N to M (at most 6), with the character already warmed up.
   - Available from the home page and from every debrief, which pre-fills the first missed or half-done step.
4. **Feedback from voice run 1** (a coached run with Mia; the transcript was pasted in chat):
   - Redos are saved in `end_session.redos`.
   - Coaching flags are under 15 words; "more flags" / "fewer flags" changes how often.
   - A half-done step 13 is recorded as partial.
   - The home page has an "Always allow" tip.
5. **Feedback from voice run 2** (objection mix, session 1547):
   - `log_rep` now returns the next setup line, so the AI says "Objection 5 of 16" and gives each verdict once.
   - New `lookup` tool: a read-only search of AV's material, in `app/src/lookup.ts`.
   - The move names are now a `moves:` list in `source/derived/objections.yaml`.
   - Redos are detected and shown on the page.
   - The debrief wording no longer refers to video moments that aren't in the brief.

## Things learned (also in AGENTS.md, "Platform caching")

- **The Claude app kept the pilot's tool list** until Blake removed and re-added the connector, which made run 1 lose its new `end_session` fields.
  - The events table proves it: there was no `initialize` or `tools/list` from `Claude-User` until 06:02 UTC, after the re-add.
  - Since then it has also fetched the list when a session ends.
  - **Tool parameters changed again in 713f89b** (new `lookup` tool, longer descriptions). If the AI behaves as if it has old tools, check `/log` for a recent `tools/list`, and if there isn't one, re-add the connector.
- **Cloudflare tells browsers to keep `/assets` for 4 hours.** Pages now link assets with `?v=<mtime>` (in `server.ts`, the `page()` function).
- **Claude also calls an MCP method `server/discover`**, which we don't implement. It's harmless and logged as an `mcp` event.

## Open: needs Blake

- **Voice tests by Blake** (checklist: `docs/m1-acceptance-tests.md`):
  - Practise a section, not yet tried by voice.
  - The objection mix with the new `log_rep` flow and `lookup`.
  - Any run in ChatGPT, since M1 hasn't been tried there.
  - Phone only.
- **Design check of the pages.** Blake has only seen them in passing.
- **Approval to stop the pilot:** `systemctl --user disable --now avpp-pilot`, and remove port 6120 from `ports`.
- **Parked ideas:** Blake said "leave that out for now", so nothing has been built for any of these:
  - heart rate from a watch or strap (Web Bluetooth; Chrome only, not iPhone);
  - voice stress analysis (ruled out: unreliable, mic conflicts, privacy);
  - a self-rated distress score (0 to 10) after each rep, with a "breathe" command and links to AV's meditations;
  - street-noise ambience;
  - character pictures.

## Open: needs Paul (AV), already flagged in content

- C2, C4 and C13, and the looper character (Pieter), have no AV source.
- The facts are marked "needs organiser review".
- AV's own health line says "plant-based", which is on AV's banned-words list.
- "Healthiest diet" remarks.
- Which exit line to reward in walk-away mode.
- Licence, and permission to show the footage.

## Known rough edges (not bugs Blake reported)

- **`lookup` ranking:** keyword plus rare-word weighting, no synonyms. For example, "lions" finds nothing, because AV's material says "natural / food chain"; the tool description tells the AI to search in AV's terms.
- **The session JSON includes the mix order** (`config.order`), even though the page hides it until the debrief.
- **Self-grading is unverified** (AGENTS.md risk 7).
- **Sample sessions in the live database** expire 24 hours after creation:
  - 7353: a coached debrief with partial steps and redos.
  - 9402: a live section with two runs.
  - 1547: Blake's objection-mix run, with redos.
