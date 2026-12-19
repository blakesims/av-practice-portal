# AV flowcharts

Structured data: [`flowcharts.yaml`](flowcharts.yaml) (verbatim AV wording, with principle, guidance and version differences per step).
Original images: the three PNGs in this folder. Full protocol: [`../protocol/`](../protocol/).

**Authoritative version:** the Outreach Protocol PDF, last updated 3 Dec 2026. The PNG quick-reference images (Nov 2026) and the Masterclass slides (Feb 2026) are older and differ. See "Versions" below.

All three flowcharts are numbered sequences, not branching trees. The protocol says the order can shift with the conversation, but no step may be skipped. The "branches" are the follow-up prompts at step 10 and the victim's-position lever, which can be used at any step.

## Directed at non-vegans (13 steps)

```mermaid
flowchart TD
  S1["1 · Qualify and Explain<br/>Hello, how do you feel about humans exploiting other animals?"]
  S2["2 · Establish Position<br/>Do you agree that humans should respect other animals?"]
  S3["3 · Put Them in the Hot Seat<br/>Do you respect other animals?"]
  S4["4 · Contradiction Acknowledgment<br/>Is it possible to respect them if you exploit them?"]
  S5["5 · Set Foundation<br/>What's your understanding of veganism?"]
  S6["6 · Dismantling Human Supremacism<br/>Do you agree that other animals don't exist for you?"]
  S7["7 · Call To Action<br/>Do you agree that humans should actively defend other animals?"]
  S8["8 · Victims' Position & Urgency<br/>If you were in your victims' position, when would you need this injustice to stop?"]
  S9["9 · Ethical Importance<br/>Do you know why you should live vegan from now?"]
  S10["10 · Address Objections<br/>Do you feel that there is anything stopping you from living vegan from now?"]
  S11["11 · Power of Choice<br/>From now, how many more animals should be exploited because of you?"]
  S12["12 · Commitment<br/>So, vegan from now?"]
  S13["13 · Opportunities<br/>Hold a screen · card + chapter · short interview"]
  S1-->S2-->S3-->S4-->S5-->S6-->S7-->S8-->S9-->S10-->S11-->S12-->S13
  S10 -. "anything else stopping you?" .-> S10
  S10 -. "if (objection) was not an issue, would you live vegan?" .-> S10
  VP(("Victims' position<br/>lever: usable at any step")) -.-> S4
  VP -.-> S12
```

| # | Principle | Question | What to say / guidance (from the full version) |
|---|---|---|---|
| 1 | Qualify and Explain | Hello, how do you feel about humans exploiting other animals? | We are showing the symptoms of human supremacy, other animals being exploited for human purposes. Just so we're on the same page, exploitation means using someone for your purposes. |
| 2 | Establish Position | Do you agree that humans should respect other animals? | |
| 3 | Put Them in the Hot Seat | Do you respect other animals? | |
| 4 | Contradiction Acknowledgment | Is it possible to respect them if you exploit them? | Address excuses by placing them in the victims' position. "Do you feel this would be an acceptable excuse to justify exploiting you?" |
| 5 | Set Foundation | What's your understanding of veganism? | Veganism is a justice movement bound by the principle that humans should live without exploiting other animals. It's about abolition, not welfare. That means you stop viewing other animals as existing for your purposes and create a world of freedom and respect for them. |
| 6 | Dismantling Human Supremacism | Do you agree that other animals don't exist for you? | (Agreement here is "paramount".) |
| 7 | Call To Action | Do you agree that humans should actively defend other animals? | |
| 8 | Victims' Position & Urgency | If you were in your victims' position, when would you need this injustice to stop? | |
| 9 | Ethical Importance | Do you know why you should live vegan from now? | Because this is a matter of justice. You'd be one more human who represents their freedom and their respect, and you'd stop lying about respecting other animals. |
| 10 | Address Objections | Do you feel that there is anything stopping you from living vegan from now? | Identify all objections: "Do you feel there is anything else stopping you?" Testing open-mindedness: "If (objection) was not an issue for you, would you live vegan?" |
| 11 | Power of Choice | From now, how many more animals should be exploited because of you? | |
| 12 | Commitment | So, vegan from now? | This is not food for thought, it's a call to action... For as long as you are not vegan, this will be happening because of you. Use all 3 core principles and most of your energy here. |
| 13 | Opportunities | Opportunities | Hold a screen; connect with an organiser; card + QR to a chapter; help them find their chapter on their phone; short interview. |

Set lines: **Denying handshakes:** "Out of respect for your victims, I am not going to shake your hand!" **Disengagement:** "Remember, if you are not vegan, you are responsible for the exploitation of animals!" **Cards:** only if the contradiction is acknowledged.

## Directed at vegans (4 steps)

```mermaid
flowchart TD
  V1["1 · Clarify Definition<br/>What's your understanding of veganism?"]
  V2["2 · Justice Isn't Optional<br/>Do you feel that it's okay for others to not live vegan?"]
  V3["3 · Moral Obligation<br/>Do you agree that you should speak up for other animals? (Like we are doing?)<br/>Would you like to join us now?"]
  V4["4 · Opportunities<br/>Hold a screen · card + chapter · short interview"]
  V1-->V2-->V3-->V4
```

## For interviews (4 questions)

1. How does it feel to no longer exploit other animals?
2. How does it feel to take a stand for other animals?
3. How will you continue to speak up for other animals?
4. What's your message to people who are still not vegan?

## Versions

| Source | Date | Non-vegan steps | Notable difference |
|---|---|---|---|
| Protocol PDF | last updated 2026-12-03 | 13 | **Authoritative.** 9 = why live vegan, 10 = anything stopping you |
| Short Nonvegan Flowchart PNG | 2026-11-07 | 13 | 9 and 10 swapped |
| Masterclass slides + Masterclass video | 2026-02-17 | 10 | No "do you respect", no "don't exist for you"; "biggest advantage of living vegan"; "defend" comes last |

The example videos are older than the December protocol, so they show earlier step orders. Use them for tone, objections and technique.
