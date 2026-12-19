// Content loader. Joins AV's own material (read directly from source/, never copied) with our
// coaching layer in content/, validates everything, and returns one typed Content object.
//
// Errors make content:check (and CI) fail; at runtime a reload with errors keeps the last good content.
// Warnings are printed but don't fail: e.g. a new AV step that has no coaching entry yet.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import Ajv2020Module from "ajv/dist/2020.js";
const Ajv2020 = (Ajv2020Module as any).default ?? Ajv2020Module;
import type {
  Brief, Character, Content, Drill, DrillTiming, Fact, Flowchart, Mode, Moment, Objection, ObjectionKind,
  Principle, Reel, Step,
} from "./types.ts";

export class ContentError extends Error {
  errors: string[];
  constructor(errors: string[]) {
    super(`Content has ${errors.length} error(s):\n- ${errors.join("\n- ")}`);
    this.errors = errors;
  }
}

const readYaml = (file: string): any => YAML.parse(fs.readFileSync(file, "utf8"));
export const normalise = (s: string) =>
  s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

const KIND_OF_FAMILY: Record<string, ObjectionKind> = {
  justification: "moral_excuse",
  misconception: "moral_excuse",
  responsibility_deflection: "moral_excuse",
  practical_barrier: "practical_barrier",
  side_topic: "side_topic",
  commitment_dodge: "hedge",
  bad_faith: "bad_faith",
};
export const KIND_LABELS: Record<ObjectionKind, string> = {
  moral_excuse: "Moral excuse",
  practical_barrier: "Practical barrier",
  side_topic: "Side topic",
  hedge: "Hedge at the close",
  bad_faith: "Bad faith / trolling",
};
const DRILL_NAMES = ["Sam", "Alex", "Chris", "Jordan", "Lee", "Robin", "Kim", "Pat", "Dani", "Max"];

/** Split a Markdown file with a `---` YAML front-matter header. */
function frontMatter(text: string): { meta: any; body: string } {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: text.trim() };
  return { meta: YAML.parse(m[1]), body: m[2].trim() };
}

/** `## name` sections of a Markdown file (HTML comments dropped). */
function sections(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const clean = text.replace(/<!--[\s\S]*?-->/g, "");
  for (const part of clean.split(/^## (?=\S+\s*$)/m).slice(1)) {
    const [first, ...rest] = part.split("\n");
    out[first.trim()] = rest.join("\n").trim();
  }
  return out;
}

export function repoRoot(): string {
  return path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
}

export function loadContent(root = repoRoot()): Content {
  const errors: string[] = [];
  const warnings: string[] = [];
  const C = (...p: string[]) => path.join(root, "content", ...p);
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validator = (name: string) => ajv.compile(JSON.parse(fs.readFileSync(C("schemas", name), "utf8")));
  const check = (v: any, data: unknown, where: string) => {
    if (!v(data)) for (const e of (v.errors ?? []) as any[]) errors.push(`${where}: ${e.instancePath || "(top)"} ${e.message}`);
  };

  const sources = readYaml(C("sources.yaml"));

  // ------------------------------------------------------------- flowchart
  const src = readYaml(path.join(root, sources.flowchart_file));
  const overlay = readYaml(C("flowchart", "flowchart.yaml"));
  const fc = src.flowcharts.find((f: any) => f.id === overlay.flowchart);
  if (!fc) throw new ContentError([`flowchart '${overlay.flowchart}' not found in ${sources.flowchart_file}`]);
  const used = new Set<string>();
  const steps: Step[] = fc.steps.map((s: any) => {
    const q = normalise(s.question);
    const matches = overlay.steps.filter((o: any) => q.includes(normalise(o.match)));
    if (matches.length > 1) errors.push(`flowchart: AV step ${s.n} matches several entries in content/flowchart/flowchart.yaml (${matches.map((m: any) => m.id).join(", ")}); make the match phrases more specific`);
    const o = matches[0];
    if (!o) warnings.push(`flowchart: AV step ${s.n} ("${s.question}") has no coaching entry in content/flowchart/flowchart.yaml; using id step_${s.n}`);
    else used.add(o.id);
    return {
      id: o?.id ?? `step_${s.n}`, n: s.n, question: s.question, principle: s.principle ?? "",
      principle_text: (s.principle_text ?? "").trim(), guidance: s.guidance?.trim(),
      follow_ups: s.follow_ups ? Object.values(s.follow_ups).map(String) : undefined,
      short: o?.short ?? s.question, done_when: o?.done_when ?? "", levers: o?.levers ?? [],
      objections: [], moments: [],
    };
  });
  for (const o of overlay.steps) if (!used.has(o.id)) errors.push(`flowchart: entry '${o.id}' (match "${o.match}") matches no step in AV's flowchart; fix the match phrase or remove the entry`);
  const stepIds = new Set(steps.map((s) => s.id));
  const stepByN = new Map(steps.map((s) => [s.n, s]));
  const protocolDate = String(src.source?.last_updated ?? "");
  const htu = fc.how_to_use ?? {};
  const flowchart: Flowchart = {
    id: fc.id, title: fc.title, protocol_date: protocolDate, steps,
    rules: htu.rules ?? [], tips: htu.tips_for_new_activists ?? [], remember: htu.remember ?? [],
    set_lines: htu.set_lines ?? {}, core_principles: src.core_principles ?? [], control_points: src.control_points ?? [],
    language_rules: src.language_rules ?? {},
    others: src.flowcharts.filter((f: any) => f.id !== fc.id).map((f: any) => ({ id: f.id, title: f.title, use_when: f.use_when, steps: f.steps.map((s: any) => ({ n: s.n, question: s.question, guidance: s.guidance?.trim() })) })),
  };
  const validAt = (at: string) => stepIds.has(at) || at === "any" || at === "footage";

  // ------------------------------------------------------------- objections
  const objSrc = readYaml(path.join(root, sources.objections_file));
  const objections = new Map<string, Objection>();
  for (const o of objSrc.objections) {
    const kind = KIND_OF_FAMILY[o.family];
    if (!kind) errors.push(`objections: '${o.id}' has unknown family '${o.family}'`);
    for (const sid of [o.drill_setup?.start_step, ...(o.drill_setup?.already_agreed ?? [])].filter(Boolean))
      if (!stepIds.has(sid)) errors.push(`objections: '${o.id}' drill_setup uses unknown step '${sid}'`);
    objections.set(o.id, {
      id: o.id, label: o.label ?? o.id.replace(/_/g, " "), family: o.family, kind: kind ?? "moral_excuse",
      typical_lines: (o.typical_lines ?? []).map((l: string) => l.replace(/\s*\[[^\]]*\]\s*$/, "").trim()),
      recommended_move: o.recommended_move ?? "", timing_rule: o.timing_rule ?? "", basis: o.basis ?? "",
      av_guidance: o.av_guidance ?? "", coach_checks: o.coach_checks ?? [],
      home_step: o.drill_setup?.start_step, home_agreed: o.drill_setup?.already_agreed ?? [], moments: [],
    });
  }
  const moves = new Map<string, string>(Object.entries(objSrc.moves ?? {}).map(([k, v]) => [k, String(v)]));
  if (!moves.size) errors.push("objections: no `moves:` list (the move vocabulary used in recommended_move)");
  for (const o of objections.values())
    for (const w of o.recommended_move.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [])
      if (!moves.has(w) && !stepIds.has(w) && !objections.has(w)) errors.push(`objections: '${o.id}' recommended_move names move '${w}', which isn't in the moves: list`);
  const objDate = String(objSrc.meta?.protocol_date ?? "");
  if (objDate && protocolDate && objDate !== protocolDate) warnings.push(`objections: written for the protocol of ${objDate}, but the flowchart source is ${protocolDate}; review step references (run scripts/update-av-content.sh, or see its prompt file)`);

  // ------------------------------------------------------------- moments
  const momSrc = readYaml(path.join(root, sources.moments_file));
  const moments = new Map<string, Moment>();
  for (const m of momSrc.moments) {
    const stepIdsForM: string[] = [];
    for (const n of m.steps ?? []) {
      const s = stepByN.get(n);
      if (s) stepIdsForM.push(s.id); else errors.push(`moments: '${m.id}' refers to step ${n}, which doesn't exist`);
    }
    for (const oid of m.objections ?? []) if (!objections.has(oid)) warnings.push(`moments: '${m.id}' refers to unknown objection '${oid}'`);
    moments.set(m.id, {
      id: m.id, video: m.video, title: m.title, start: m.start, start_s: m.start_s, url: m.url, kind: m.kind,
      steps: stepIdsForM, objections: m.objections ?? [], principles: m.principles ?? [],
      what_happens: m.what_happens, quote: m.quote, why_useful: m.why_useful, strength: m.strength,
    });
  }
  const momDate = String(momSrc.meta?.protocol_date ?? "");
  if (momDate && protocolDate && momDate !== protocolDate) warnings.push(`moments: step numbers follow the protocol of ${momDate}, but the flowchart source is ${protocolDate}; re-map them (run scripts/update-av-content.sh, or see its prompt file)`);
  const rank = (a: Moment, b: Moment) => (a.strength === b.strength ? 0 : a.strength === "strong" ? -1 : 1);
  for (const s of steps) s.moments = [...moments.values()].filter((m) => m.steps.includes(s.id)).sort(rank).map((m) => m.id);
  for (const o of objections.values()) o.moments = [...moments.values()].filter((m) => m.objections.includes(o.id)).sort(rank).map((m) => m.id);
  for (const s of steps) s.objections = [...objections.values()].filter((o) => o.home_step === s.id).map((o) => o.id);

  // ------------------------------------------------------------- rubric, facts
  const rubric = readYaml(C("rubric", "coaching-principles.yaml"));
  const principles: Principle[] = rubric.principles;
  for (const p of principles) for (const k of ["id", "name", "brief"]) if (!(p as any)[k]) errors.push(`rubric: principle ${p.id ?? "?"} is missing '${k}'`);
  const principleIds = new Set(principles.map((p) => p.id));
  const factsFile = C("facts", "facts.yaml");
  if (!fs.existsSync(factsFile)) errors.push("facts/facts.yaml is missing");
  const factsDoc = (fs.existsSync(factsFile) && readYaml(factsFile)) || { review_status: "", facts: [], dont_say: [] };
  check(validator("facts.schema.json"), factsDoc, "facts/facts.yaml");

  const checkRefs = (where: string, refs: { principles?: string[]; moments?: string[] }) => {
    for (const p of refs.principles ?? []) if (!principleIds.has(p)) errors.push(`${where}: unknown principle '${p}'`);
    for (const m of refs.moments ?? []) if (!moments.has(m)) errors.push(`${where}: unknown video moment '${m}'`);
  };

  // ------------------------------------------------------------- characters
  const charV = validator("character.schema.json");
  const characters = new Map<string, Character>();
  for (const f of fs.readdirSync(C("characters")).filter((f) => f.endsWith(".yaml")).sort()) {
    const where = `characters/${f}`;
    const ch = readYaml(C("characters", f));
    check(charV, ch, where);
    if (ch?.id !== f.replace(/\.yaml$/, "")) errors.push(`${where}: id '${ch?.id}' must equal the file name`);
    for (const o of ch?.objections ?? []) {
      if (!validAt(o.at)) errors.push(`${where}: objection at '${o.at}' is not a step id, 'footage' or 'any'`);
      if (o.objection && !objections.has(o.objection)) errors.push(`${where}: unknown objection id '${o.objection}'`);
    }
    checkRefs(where, { principles: ch?.target_principles, moments: ch?.moments });
    if (ch?.id) characters.set(ch.id, ch);
  }
  if (!characters.size) errors.push("characters: none found");

  // ------------------------------------------------------------- drills
  const drillV = validator("drill.schema.json");
  const drills = new Map<string, Drill>();
  const qOf = (id: string) => steps.find((s) => s.id === id)?.question ?? id;
  const before = (id: string) => steps.slice(0, Math.max(0, steps.findIndex((s) => s.id === id))).map((s) => s.id);
  const idx = (id: string) => steps.findIndex((s) => s.id === id);
  let nameI = 0;
  for (const o of objections.values()) {
    // Automatic drill from the catalogue. EARLY = before respect + "exploiting isn't respect" are agreed
    // (step 4); LATE = after. Hedges only happen late, trolls are a walk-away from the start.
    const home = o.home_step ?? "s2_should_respect";
    const homeI = idx(home);
    const s4 = Math.max(idx("s4_contradiction"), 3);
    const mk = (start: string, agreed: string[], label: string): DrillTiming => {
      const first = o.typical_lines[0] ?? "";
      return {
        start_step: start, already_agreed: agreed,
        scene: `${label}. You've just asked: "${qOf(start)}"`,
        example_opener: qOf(start), example_reply: first,
        good_move: `${o.recommended_move} Timing: ${o.timing_rule} AV guidance: ${o.av_guidance}`.trim(),
        mistakes: o.coach_checks.length ? `Coach checks: ${o.coach_checks.join(" ")}` : undefined,
      };
    };
    const timings: Drill["timings"] = {};
    if (o.kind !== "hedge") {
      const start = homeI >= 0 && homeI <= s4 ? home : "s2_should_respect";
      timings.early = mk(start, homeI >= 0 && homeI <= s4 && o.home_agreed.length ? o.home_agreed : before(start), "Early in the conversation, before the foundation is agreed");
    }
    if (o.kind !== "bad_faith") {
      const start = homeI > s4 ? home : (stepIds.has("s10_stopping") ? "s10_stopping" : home);
      timings.late = mk(start, homeI > s4 && o.home_agreed.length ? o.home_agreed : before(start), "Late in the conversation: they've agreed with the steps so far");
    }
    const name = DRILL_NAMES[nameI++ % DRILL_NAMES.length];
    drills.set(o.id, {
      id: o.id, title: o.label, objection: o.id, kind: o.kind, family: o.family,
      character: { name, description: `${name}, a member of the public in their thirties who has stopped at the screens. Says it like they mean it.` },
      variations: o.typical_lines, reps: 5, timings, target_principles: ["C1", "C2"], moments: o.moments.slice(0, 3),
      review: o.basis !== "sourced" ? `AV basis for this objection: ${o.basis}` : undefined, auto: true,
    });
  }
  if (fs.existsSync(C("drills"))) for (const f of fs.readdirSync(C("drills")).filter((f) => f.endsWith(".yaml")).sort()) {
    const where = `drills/${f}`;
    const d = readYaml(C("drills", f));
    check(drillV, d, where);
    if (d?.id !== f.replace(/\.yaml$/, "")) errors.push(`${where}: id '${d?.id}' must equal the file name`);
    const o = objections.get(d?.objection);
    if (!o) { errors.push(`${where}: unknown objection '${d?.objection}'`); continue; }
    for (const [t, tm] of Object.entries<any>(d.timings ?? {}))
      for (const sid of [tm.start_step, ...(tm.already_agreed ?? [])]) if (!stepIds.has(sid)) errors.push(`${where}: timing '${t}' uses unknown step '${sid}'`);
    checkRefs(where, { principles: d.target_principles, moments: d.moments });
    drills.set(d.id, { ...d, kind: o.kind, family: o.family, reps: d.reps ?? 5, target_principles: d.target_principles ?? ["C1", "C2"], moments: d.moments ?? o.moments.slice(0, 3), auto: false });
  }

  // ------------------------------------------------------------- modes
  const modes = new Map<string, Mode>();
  for (const f of fs.readdirSync(C("modes")).filter((f) => f.endsWith(".md"))) {
    const { meta, body } = frontMatter(fs.readFileSync(C("modes", f), "utf8"));
    const where = `modes/${f}`;
    if (meta.id !== f.replace(/\.md$/, "")) errors.push(`${where}: front-matter id '${meta.id}' must equal the file name`);
    if (!["character", "drill", "mix", "none"].includes(meta.needs)) errors.push(`${where}: needs must be character, drill, mix or none`);
    if (!["character", "reversal", "none"].includes(meta.roleplay)) errors.push(`${where}: roleplay must be character, reversal or none`);
    if (!meta.title || !meta.summary) errors.push(`${where}: title and summary are required`);
    modes.set(meta.id, { id: meta.id, title: meta.title, summary: meta.summary, needs: meta.needs, roleplay: meta.roleplay,
      logs_reps: !!meta.logs_reps, section: !!meta.section, archetypes: meta.archetypes, order: meta.order ?? 99, body });
  }
  for (const req of ["full-run", "coached", "drill"]) if (!modes.has(req)) errors.push(`modes: '${req}.md' is required`);

  // ------------------------------------------------------------- brief pieces
  const B = (f: string) => fs.readFileSync(C("brief", f), "utf8").trim();
  const opening = sections(B("opening.md"));
  const brief: Brief = {
    roleplay_state: B("roleplay-state.md"), roleplay_state_reversal: B("roleplay-state-reversal.md"),
    role_contract: B("role-contract.md"), debrief: B("debrief.md"),
    opening: { character: opening.character ?? "", reversal: opening.reversal ?? "", none: opening.none ?? "", mix: opening.mix ?? "", seam: opening.seam ?? "" },
  };
  for (const k of ["character", "reversal", "none", "mix", "seam"] as const) if (!brief.opening[k]) errors.push(`brief/opening.md: missing '## ${k}' section`);

  // ------------------------------------------------------------- objection mix
  const mix = readYaml(C("objection-mix.yaml"));
  check(validator("objection-mix.schema.json"), mix, "objection-mix.yaml");
  for (const id of mix?.objections ?? []) {
    if (!objections.has(id)) errors.push(`objection-mix.yaml: unknown objection '${id}'`);
    else if (!objections.get(id)!.home_step) errors.push(`objection-mix.yaml: objection '${id}' has no drill_setup.start_step in the catalogue`);
  }

  // ------------------------------------------------------------- footage
  const reels: Reel[] = (readYaml(C("footage.yaml"))?.reels ?? []).map((r: any) => ({ ...r, path: path.join(root, "media", "web", r.file) }));

  if (errors.length) throw Object.assign(new ContentError(errors), { warnings });
  return { root, flowchart, objections, moves, moments, principles, facts: factsDoc as Content["facts"],
    characters, drills, modes, brief, reels, mix, warnings, loaded_at: new Date().toISOString() };
}
