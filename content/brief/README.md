# Brief pieces

The AI's brief (what `start_session` returns) is assembled from these files plus the flowchart,
characters, modes, rubric and facts. Order and assembly: `app/src/brief.ts` (PRD §6.3).

`{{placeholders}}` are filled in by the app. Unknown placeholders fail `npm run content:check`.

- `roleplay-state.md`: the block at the very top AND the very bottom of every roleplay brief. It stops
  the model answering as an assistant (pilot failure P3). Re-test by voice in both apps after any change.
- `roleplay-state-reversal.md`: the same for role reversal (the AI plays the outreacher).
- `role-contract.md`: who the AI is, session rules, voice commands, AV language.
- `debrief.md`: how to debrief and call `end_session`.
- `opening.md`: the AI's first reply.
