# AV Practice Portal (AVPP)

A free, open-source practice partner for [Anonymous for the Voiceless](https://www.anonymousforthevoiceless.org) Cube of Truth outreach.

Connect it to your own Claude or ChatGPT, open the practice page (AV's flowchart and real cube footage on screen), and talk the conversation through by voice. The AI plays a member of the public, then coaches you on which flowchart steps you covered, what you missed, and when you should have walked away.

**Status:** the proof of concept (`pilot/`) passed in the Claude and ChatGPT apps by voice. The full build (spec v0.2) is next. See [`docs/prd.md`](docs/prd.md) for the spec and [`AGENTS.md`](AGENTS.md) for the build plan.

## Repository layout

- `docs/prd.md`: product requirements
- `source/`: AV's training material, collected from the [Activism 101](https://cubeoftruth.com/en/activism101) page: flowcharts (images, PDF and a structured YAML version), the Masterclass and Volunteer Briefing transcripts, 15 real outreach example transcripts, core principles, and resource links
- `scripts/fetch_sources.py`: re-fetches all of the above
- `mockups/`: practice-page mockups for review
- `pilot/`: the working proof of concept (MCP connector, practice page, test log) and its test plan

AV's training material belongs to Anonymous for the Voiceless and is used with permission. The licence for the code and content is still to be decided.
