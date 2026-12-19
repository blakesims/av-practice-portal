// Validates all content (schemas, cross-references, AV source joins) and measures every brief.
// Run after any content change: `npm run content:check`. Exit code 1 on errors or an oversized brief.
import { loadContent, ContentError } from "../src/content/load.ts";
import { buildBrief, placeholders, type SessionConfig } from "../src/brief.ts";

// PRD §6.3: keep briefs under ~6k tokens. Estimated as chars/4, which overcounts English a little.
const WARN_TOKENS = Number(process.env.BRIEF_WARN_TOKENS || 6000);
const MAX_TOKENS = Number(process.env.BRIEF_MAX_TOKENS || 6500);

let c;
try {
  c = loadContent();
} catch (e) {
  if (e instanceof ContentError) {
    console.error(e.message);
    for (const w of (e as any).warnings ?? []) console.warn(`warning: ${w}`);
    process.exit(1);
  }
  throw e;
}
for (const w of c.warnings) console.warn(`warning: ${w}`);

const known = new Set(["heading_suffix", "NAME", "name", "opener", "reply", "role_sentence", "language_terms", "say_instead", "language_donts", "health_line", "step_count", "what"]);
const bad: string[] = [];
for (const [k, tpl] of Object.entries({ ...c.brief, ...Object.fromEntries(Object.entries(c.brief.opening).map(([k, v]) => [`opening.${k}`, v])) })) {
  if (typeof tpl !== "string") continue;
  for (const p of placeholders(tpl)) if (!known.has(p)) bad.push(`brief ${k}: unknown placeholder {{${p}}}`);
}

// Build every possible brief and measure it.
// Sections: a few typical ranges (start, middle, the close).
const sectionRanges = (c: any) => { const st = c.flowchart.steps, L = st.length; return [[1, 3], [4, 6], [L - 3, L - 1], [1, 6], [L - 5, L]].map(([a, b]) => ({ from: st[a - 1].id, to: st[b - 1].id })); };
const configs: SessionConfig[] = [];
for (const m of c.modes.values()) {
  if (m.needs === "character") for (const ch of c.characters.values()) { if (!m.archetypes || m.archetypes.includes(ch.archetype)) for (const r of m.section ? sectionRanges(c) : [{}]) configs.push({ mode: m.id, character: ch.id, ...r }); }
  else if (m.needs === "drill") for (const d of c.drills.values()) for (const t of Object.keys(d.timings)) configs.push({ mode: m.id, drill: d.id, timing: t as "early" | "late" });
  else if (m.needs === "mix") configs.push({ mode: m.id, order: c.mix.objections });
  else configs.push({ mode: m.id });
}
let max = { tokens: 0, label: "" };
let over = 0;
for (const cfg of configs) {
  try {
    const b = buildBrief(c, { code: "1234", config: cfg, origin: "page" }, "https://example.org");
    if (b.tokens_est > max.tokens) max = { tokens: b.tokens_est, label: JSON.stringify(cfg) };
    if (b.tokens_est > MAX_TOKENS) bad.push(`brief too long (~${b.tokens_est} tokens > ${MAX_TOKENS}): ${JSON.stringify(cfg)}`);
    else if (b.tokens_est > WARN_TOKENS) over++;
  } catch (e) {
    bad.push(`brief failed for ${JSON.stringify(cfg)}: ${(e as Error).message}`);
  }
}
const auto = [...c.drills.values()].filter((d) => d.auto).length;
console.log(`flowchart: ${c.flowchart.steps.length} steps (AV protocol ${c.flowchart.protocol_date})`);
console.log(`characters: ${c.characters.size} · modes: ${c.modes.size} · drills: ${c.drills.size} (${c.drills.size - auto} hand-written) · objections: ${c.objections.size} · moments: ${c.moments.size} · principles: ${c.principles.length} · facts: ${c.facts.facts.length}`);
console.log(`briefs: ${configs.length} built, largest ~${max.tokens} tokens ${max.label}`);
if (over) console.warn(`warning: ${over} brief(s) over ~${WARN_TOKENS} tokens (limit ${MAX_TOKENS}); trim content if this grows`);
if (bad.length) { console.error(bad.map((b) => `error: ${b}`).join("\n")); process.exit(1); }
console.log("content OK");
