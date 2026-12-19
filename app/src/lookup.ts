// lookup: a small keyword search over AV's own material, for technique questions the volunteer asks
// mid-practice ("when do I tell vegetarians about dairy?"). Deliberately simple: no index, no
// embeddings. The material is a few hundred entries and is reloaded with the content.
import type { Content } from "./content/types.ts";
import { KIND_LABELS } from "./content/load.ts";

const STOP = new Set(("the and for are but not you your yours with what when where which who why how does did doing done this that these those there their them they " +
  "have has had was were will would should could can cant don't dont about into onto from then than just like also very really some any much many more most " +
  "i'm im me my mine our ours its it's is be been being do to of in on at by or if so as an a av say said tell ask asking point step steps").split(" "));

/** Lower-case word stems, without stop words. "vegetarians" → "vegetarian". */
export function terms(q: string): string[] {
  return [...new Set(q.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.replace(/'s$/, "").replace(/(ies)$/, "y").replace(/(?<=[a-z]{3})s$/, "")))];
}

interface Hit { score: number; text: string }

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export function lookup(c: Content, query: string, max = 6): string {
  const q = terms(query);
  if (!q.length) return "Ask with a few key words, e.g. \"vegetarian dairy\" or \"protein at step 10\".";
  // Gather every entry first, then weight each query word by how rare it is (inverse document frequency):
  // "animals" is everywhere and counts for little; "vegetarian" or "lions" decide the ranking.
  const docs: { body: string; title: string; boost: number; text: string }[] = [];
  const add = (title: string, body: string, text: string, boost = 0) => docs.push({ title: title.toLowerCase(), body: body.toLowerCase(), text, boost });
  const stepOf = (id?: string) => c.flowchart.steps.find((s) => s.id === id)?.n;

  for (const o of c.objections.values())
    add(o.label + " " + o.id.replace(/_/g, " "), [o.typical_lines.join(" "), o.recommended_move, o.timing_rule, o.av_guidance].join(" "),
      clip(`OBJECTION "${o.label}" (${KIND_LABELS[o.kind].toLowerCase()}, usually at step ${stepOf(o.home_step) ?? "?"}). Good move: ${o.recommended_move} When: ${o.timing_rule} AV's own words: ${o.av_guidance}`, 900), 0.5);
  for (const m of c.moments.values())
    add(m.title, [m.what_happens, m.quote ?? "", m.why_useful ?? "", m.objections.join(" ").replace(/_/g, " ")].join(" "),
      clip(`VIDEO "${m.title}" at ${m.start} (${m.url}): ${m.what_happens}${m.quote ? ` Quote: "${m.quote}"` : ""}`, 500));
  for (const p of c.principles) add(p.name, `${p.brief} ${p.description ?? ""}`, `PRINCIPLE ${p.id} ${p.name}: ${p.brief}`);
  for (const f of c.facts.facts) add(f.topic ?? "", `${f.claim} ${f.note ?? ""} ${(f.keywords ?? []).join(" ")}`, `FACT (${c.facts.review_status}): ${f.claim}${f.note ? ` Note: ${f.note}` : ""}`);
  for (const d of c.facts.dont_say) add("", `${d.claim} ${d.why} ${(d.keywords ?? []).join(" ")}`, `DON'T SAY "${d.claim}": ${d.why} Instead: ${d.instead}`);
  for (const st of c.flowchart.steps)
    add(`${st.question} ${st.principle}`, `${st.principle_text} ${st.guidance ?? ""}`, clip(`STEP ${st.n} "${st.question}" [${st.principle}] ${st.principle_text}${st.guidance ? ` What to say: ${st.guidance}` : ""}`, 600));

  const has = (d: { title: string; body: string }, w: string) => d.title.includes(w) || d.body.includes(w);
  const idf = new Map(q.map((w) => [w, Math.log(1 + docs.length / (1 + docs.filter((d) => has(d, w)).length))]));
  const hits: Hit[] = [];
  for (const d of docs) {
    let s = 0;
    for (const w of q) s += d.title.includes(w) ? 2 * idf.get(w)! : d.body.includes(w) ? idf.get(w)! : 0;
    if (s > 0) hits.push({ score: s + (s > 0 ? d.boost : 0), text: d.text });
  }

  hits.sort((a, b) => b.score - a.score);
  const top = hits.filter((h) => h.score >= (hits[0]?.score ?? 0) * 0.35).slice(0, max);
  if (!top.length) return `Nothing in AV's material matched "${query}". Answer from the brief, and say it's your own reading rather than AV's guidance.`;
  return [
    `From AV's material (best matches for "${query}"). Answer in 2 or 3 spoken sentences, say which source it comes from (e.g. "in one of AV's example videos"), and offer to go back in.`,
    ...top.map((h) => `- ${h.text}`),
  ].join("\n");
}
