// Builds the brief that start_session returns (PRD §6.3). Order matters: the roleplay-state block goes
// first AND last, because models weight both ends of a long text most (pilot lesson P3).
import type { Character, Content, Drill, DrillTiming, Mode, Step } from "./content/types.ts";
import { KIND_LABELS } from "./content/load.ts";

export interface SessionConfig {
  mode: string;
  character?: string;
  drill?: string;
  timing?: "early" | "late";
  order?: string[]; // objection mix: objection ids in this session's (random) order
  from?: string; // practise a section: first and last step ids (ids, not numbers, so AV reordering steps can't break a stored session)
  to?: string;
}

/** Sets cfg.from / cfg.to from step numbers, as the volunteer and the AI say them. */
export function withSection(c: Content, cfg: SessionConfig, fromStep?: number | null, toStep?: number | null): SessionConfig {
  const id = (n?: number | null) => (n ? c.flowchart.steps.find((s) => s.n === Number(n))?.id ?? `step ${n}` : undefined);
  return { ...cfg, ...(fromStep ? { from: id(fromStep) } : {}), ...(toStep ? { to: id(toStep) } : {}) };
}

export const MAX_SECTION = 6;
const stepN = (c: Content, id?: string) => c.flowchart.steps.find((s) => s.id === id)?.n;

export interface BriefSession {
  code: string;
  config: SessionConfig;
  origin: "page" | "chat";
}

/** Fill {{placeholders}}. Throws on a placeholder with no value, so a typo in content fails tests. */
export function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in vars)) throw new Error(`Unknown placeholder {{${k}}} in brief template`);
    return String(vars[k]);
  });
}

export function placeholders(tpl: string): string[] {
  return [...tpl.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
}

/** Checks a config against the content. Returns an error message, or null if it's valid. */
export function validateConfig(c: Content, cfg: SessionConfig): string | null {
  const mode = c.modes.get(cfg.mode);
  if (!mode) return `Unknown mode '${cfg.mode}'. Modes: ${[...c.modes.keys()].join(", ")}`;
  if (mode.needs === "character") {
    const ch = cfg.character && c.characters.get(cfg.character);
    if (!ch) return `Mode '${mode.id}' needs a character. Characters: ${[...c.characters.keys()].join(", ")}`;
    if (mode.archetypes && !mode.archetypes.includes(ch.archetype)) return `Mode '${mode.id}' needs a ${mode.archetypes.join(" or ")} character`;
  }
  if (mode.section) {
    const last = c.flowchart.steps.length;
    const a = stepN(c, cfg.from), b = cfg.to ? stepN(c, cfg.to) : a;
    if (!a) return `Mode '${mode.id}' needs a first step (from_step, 1 to ${last}).`;
    if (!b || b < a) return `The last step (to_step) must be between ${a} and ${last}.`;
    if (b - a + 1 > MAX_SECTION) return `A section is at most ${MAX_SECTION} steps (asked: ${a} to ${b}). For the whole conversation use mode "coached" or "full-run".`;
  }
  if (mode.needs === "drill") {
    const d = cfg.drill && c.drills.get(cfg.drill);
    if (!d) return `Mode 'drill' needs a drill (an objection id).`;
    if (cfg.timing && !d.timings[cfg.timing]) return `Drill '${d.id}' has no '${cfg.timing}' timing; it has: ${Object.keys(d.timings).join(", ")}`;
  }
  if (mode.needs === "mix") for (const id of cfg.order ?? []) if (!c.objections.get(id)?.home_step) return `Objection mix: unknown objection '${id}'`;
  return null;
}

/** Fills in defaults (e.g. the drill timing) so the stored config is complete. */
export function normaliseConfig(c: Content, cfg: SessionConfig): SessionConfig {
  const mode = c.modes.get(cfg.mode)!;
  const out: SessionConfig = { mode: cfg.mode };
  if (mode.needs === "character") out.character = cfg.character;
  if (mode.section) {
    const a = stepN(c, cfg.from)!, last = c.flowchart.steps.length;
    out.from = cfg.from;
    out.to = cfg.to ?? c.flowchart.steps.find((s) => s.n === Math.min(a + 2, last))!.id;
  }
  if (mode.needs === "drill") {
    const d = c.drills.get(cfg.drill!)!;
    out.drill = d.id;
    out.timing = cfg.timing && d.timings[cfg.timing] ? cfg.timing : d.timings.late ? "late" : "early";
  }
  if (mode.needs === "mix") out.order = cfg.order?.length ? cfg.order : shuffle(c.mix.objections);
  return out;
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** One-line human description, used by the page, the opening line and list_options. */
export function describeConfig(c: Content, cfg: SessionConfig): string {
  const mode = c.modes.get(cfg.mode);
  if (!mode) return cfg.mode;
  if (mode.needs === "drill") {
    const d = c.drills.get(cfg.drill ?? "");
    return `Objection drill: ${d?.title ?? cfg.drill}, raised ${cfg.timing ?? "late"}`;
  }
  if (mode.needs === "mix") return `${mode.title}: ${(cfg.order ?? c.mix.objections).length} common objections in random order`;
  if (mode.needs === "character") {
    const ch = c.characters.get(cfg.character ?? "");
    const sec = mode.section ? `, steps ${stepN(c, cfg.from)} to ${stepN(c, cfg.to)}` : "";
    return `${mode.title}${sec} with ${ch ? `${ch.name}, ${ch.display.charAt(0).toLowerCase() + ch.display.slice(1)} (${ch.difficulty}/5)` : cfg.character}`;
  }
  return mode.title;
}

const stepRef = (c: Content, id: string) => {
  const s = c.flowchart.steps.find((x) => x.id === id);
  return s ? `step ${s.n} (${s.short})` : id;
};

function characterSheet(c: Content, ch: Character, forVolunteer: boolean): string {
  const at = (a: string) => (a === "any" ? "any time" : a === "footage" ? "when the footage comes up" : `at ${stepRef(c, a)}`);
  const lines = [
    forVolunteer
      ? `# CHARACTER THE VOLUNTEER PLAYS: ${ch.name.toUpperCase()} (difficulty ${ch.difficulty} of 5, ${ch.archetype.replace("_", " ")}). They may improvise beyond this sheet.`
      : `# CHARACTER: ${ch.name.toUpperCase()} (difficulty ${ch.difficulty} of 5, ${ch.archetype.replace("_", " ")})`,
    `- Scene (say this, then wait): "${ch.scene}"`,
    `- Backstory: ${Object.entries(ch.backstory).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join("; ")}.`,
    `- Voice: ${ch.voice.style} Turn length: ${ch.voice.turn_length}.`,
    `- Resistance: ${ch.resistance.profile} Moves on only when: ${ch.resistance.moves_on}${ch.resistance.never_concedes?.length ? ` Never concedes: ${ch.resistance.never_concedes.join("; ")}.` : ""}`,
    `- Objections, in order (raise each where it fits, light variation allowed):`,
    ...ch.objections.map((o, i) => `  ${i + 1}. ${at(o.at)}: "${o.line}"${o.objection ? ` [${o.objection}]` : ""}${o.loops_back ? " (comes back to this when stuck)" : ""}`),
  ];
  if (ch.walk_away_signals) lines.push(`- Walk-away: ${ch.walk_away_signals}`);
  lines.push(`- Win condition: ${ch.win_condition}`, `- Coach notes: ${ch.coach_notes}`);
  return lines.join("\n");
}

function drillSheet(c: Content, d: Drill, timing: "early" | "late", t: DrillTiming): string {
  const agreed = t.already_agreed.map((id) => stepRef(c, id));
  const start = c.flowchart.steps.find((s) => s.id === t.start_step);
  const obj = c.objections.get(d.objection);
  const moment = d.moments.map((id) => c.moments.get(id)).find(Boolean);
  return [
    `# DRILL: ${d.title.toUpperCase()} (${KIND_LABELS[d.kind].toLowerCase()}, raised ${timing.toUpperCase()})`,
    `- Reps: ${d.reps}.`,
    `- Character: ${d.character.description}${/sentences per turn/.test(d.character.description) ? "" : " 1 to 2 sentences per turn."}`,
    `- Variations to rotate: ${d.variations.map((v) => `"${v}"`).join(" / ")}`,
    `- Already agreed: ${agreed.length ? agreed.join(", ") : "nothing yet"}. Each rep starts at step ${start?.n}: "${start?.question}"`,
    `- Scene (say this, then wait): "${t.scene}"`,
    `- What good looks like (do not tell the volunteer in advance; use it for verdicts): ${t.good_move}`,
    t.mistakes ? `- Mistakes: ${t.mistakes}` : "",
    obj && d.auto ? `- AV's kind of objection: ${KIND_LABELS[d.kind]}. Score the move, not the wording.` : "",
    `- Moves for log_rep: victims_position, one_line_then_step, why_not_how, refuse_side_topic, health_line, test_open_mind, identify_all, lock_in, reassert, their_words, disengage, answered_at_length, debated, conceded, other.`,
    moment ? `- Real example (mention it in the summary; the link is on their practice page): ${moment.title}, ${moment.start}: ${moment.what_happens}` : "",
  ].filter(Boolean).join("\n");
}

/** Practise a section: where the character stands at the start of each rep, and what's due in the section. */
function sectionSheet(c: Content, ch: Character, from: string, to: string): string {
  const a = stepN(c, from)!, b = stepN(c, to)!;
  const atN = (at: string) => (at === "footage" ? 1 : at === "any" ? null : stepN(c, at) ?? null);
  const before = ch.objections.filter((o) => { const n = atN(o.at); return n != null && n < a; });
  const num = (o: Character["objections"][number]) => ch.objections.indexOf(o) + 1;
  const due = ch.objections.filter((o) => { const n = atN(o.at); return n == null || (n >= a && n <= b); });
  const agreed = c.flowchart.steps.filter((s) => s.n < a);
  const q = (n: number) => c.flowchart.steps.find((s) => s.n === n)!;
  return [
    `# SECTION: STEPS ${a} TO ${b} (practise on a loop)`,
    `- Already happened, before every rep: ${agreed.length ? `steps 1 to ${a - 1} agreed (${agreed.map((s) => s.short).join(", ")})` : "nothing: this is the start of the conversation"}.${before.length ? ` ${ch.name} has already raised and dropped objection${before.length > 1 ? "s" : ""} ${before.map(num).join(", ")}.` : ""}`,
    `- Due in this section: ${due.length ? `objection${due.length > 1 ? "s" : ""} ${due.map((o) => `${num(o)}${o.at === "any" ? " (if it fits)" : ""}`).join(", ")} from the character sheet` : "no set objections; use the resistance profile"}.`,
    `- Each rep starts when the volunteer asks step ${a}: "${q(a).question}" and ends after step ${b}: "${q(b).question}"`,
  ].join("\n");
}

/** The objection mix: one compact entry per objection, in this session's order. */
function mixSheet(c: Content, order: string[]): string {
  const m = c.mix;
  const entries = order.map((id, i) => {
    const o = c.objections.get(id)!;
    const s = c.flowchart.steps.find((x) => x.id === o.home_step);
    return `${i + 1}. ${o.label} [${o.id}] (${KIND_LABELS[o.kind].toLowerCase()}, step ${s?.n ?? "?"}): "${o.typical_lines[0] ?? ""}" Good move: ${o.recommended_move}`;
  });
  return [
    `# OBJECTION MIX: ${order.length} OBJECTIONS, IN THIS ORDER`,
    `- Character: ${m.character.name}. ${m.character.description} 1 to 2 sentences per turn.`,
    `- Scene (say this, then wait): "${m.character.name}, thirties, has stopped at the screens and has an answer for everything. I'll set the moment before each rep; you respond."`,
    `- Each rep is set at the step shown, with every step before it already agreed. The lines are real quotes from AV's videos: say them naturally in Sam's voice, and vary them on redos.`,
    `- The good move is for your verdicts; don't tell the volunteer in advance. Score the move for the kind of objection and the timing, not the wording.`,
    `- Moves for log_rep: victims_position, one_line_then_step, why_not_how, refuse_side_topic, health_line, test_open_mind, identify_all, lock_in, reassert, their_words, disengage, answered_at_length, debated, conceded, other.`,
    ...entries,
  ].join("\n");
}

/** compact: without AV's longer principle explanations (true for all steps, or a predicate: which steps to shorten). */
function flowchartText(c: Content, compact: boolean | ((s: Step) => boolean) = false): string {
  const f = c.flowchart;
  const step = (s: Step) => {
    const short = typeof compact === "function" ? compact(s) : compact;
    let line = `${s.n}. "${s.question}" [${s.principle}]${short ? "" : ` ${s.principle_text}`}`;
    if (s.guidance) line += ` What to say: ${s.guidance}`;
    if (s.follow_ups?.length) line += ` Follow-ups: ${s.follow_ups.map((x) => `"${x}"`).join(" / ")}`;
    return line;
  };
  const sl = f.set_lines;
  return [
    `# AV FLOWCHART: ${f.title.toUpperCase()} (AV Outreach Protocol, last updated ${f.protocol_date}). Refer to steps by number.`,
    "",
    ...f.steps.map(step),
    "",
    "How to use it: " + f.rules.join(" "),
    f.tips.length ? "Tips: " + f.tips.join(" ") : "",
    Object.keys(sl).length
      ? `Set lines: ${Object.entries(sl).map(([k, v]) => `${k.replace(/_/g, " ")}: "${v}"`).join(" ")}`
      : "",
  ].filter((x) => x !== "").join("\n");
}

function principlesText(c: Content): string {
  return ["# COACHING PRINCIPLES (refer to them by id in feedback)", "", ...c.principles.map((p) => `- ${p.id} ${p.brief}`)].join("\n");
}

/** Facts without keywords always go in; others only if a keyword appears in the session's sheet (or in free chat). */
function factsText(c: Content, sheet: string | null): string {
  const f = c.facts;
  const text = sheet?.toLowerCase();
  const fits = (x: { keywords?: string[] }) => !x.keywords?.length || text == null || x.keywords.some((k) => text.includes(k.toLowerCase()));
  const facts = f.facts.filter(fits), dont = f.dont_say.filter(fits);
  if (!facts.length && !dont.length) return "";
  return [
    "# FACTS (use only these for numbers; correct the volunteer's errors from this list in the debrief)",
    ...facts.map((x) => `- ${x.claim}`),
    dont.length ? "Don't say:" : "",
    ...dont.map((x) => `- "${x.claim}": ${x.instead}`),
  ].filter(Boolean).join("\n");
}

function objectionsGuide(c: Content): string {
  return [
    "# OBJECTION GUIDE (AV's move depends on the kind of objection)",
    ...[...c.objections.values()].map((o) => `- ${o.label} (${KIND_LABELS[o.kind].toLowerCase()}): ${o.recommended_move}`),
  ].join("\n");
}

function languageVars(c: Content) {
  const lr = c.flowchart.language_rules;
  const terms = (lr.unacceptable_terms ?? []).map((t) => t.replace(/"/g, "")).join(", ");
  const say = (lr.say_instead ?? []).map((s) => `${s.good.map((g) => `"${g}"`).join(" / ")}, not "${s.bad}"`).join("; ");
  const health = lr.health_questions?.match(/E\.g\.\s*"([^"]+)"/)?.[1] ?? "";
  return {
    language_terms: terms || "(none listed)",
    say_instead: say || "\"you are responsible for this\"",
    language_donts: (lr.other_donts ?? []).join(" "),
    health_line: health,
  };
}

export interface BuiltBrief { text: string; chars: number; tokens_est: number }

export function buildBrief(c: Content, s: BriefSession, publicUrl: string): BuiltBrief {
  const cfg = s.config;
  const mode = c.modes.get(cfg.mode) as Mode;
  const ch = cfg.character ? c.characters.get(cfg.character) : undefined;
  const d = cfg.drill ? c.drills.get(cfg.drill) : undefined;
  const timing = d ? (cfg.timing ?? "late") : undefined;
  const t = d && timing ? d.timings[timing] : undefined;
  const step1 = c.flowchart.steps[0]?.question ?? "Hello, how do you feel about humans exploiting other animals?";

  const kind = mode.roleplay;
  const order = mode.needs === "mix" ? (cfg.order ?? c.mix.objections) : undefined;
  const firstMix = order ? c.objections.get(order[0]) : undefined;
  const section = mode.section && ch && cfg.from && cfg.to ? { from: cfg.from, to: cfg.to } : undefined;
  const sectionObj = section ? ch!.objections.find((o) => o.at === section.from) : undefined;
  const name = d ? d.character.name : order ? c.mix.character.name : ch?.name ?? "";
  const opener = t ? t.example_opener : firstMix ? (c.flowchart.steps.find((s) => s.id === firstMix.home_step)?.question ?? step1)
    : section ? (c.flowchart.steps.find((s) => s.id === section.from)?.question ?? step1) : step1;
  const reply = t ? t.example_reply : firstMix ? (firstMix.typical_lines[0] ?? "") : sectionObj ? sectionObj.line : ch?.example_reply ?? "";
  const state = (where: "start" | "end") => {
    if (kind === "none") return "";
    const tpl = kind === "reversal" ? c.brief.roleplay_state_reversal : c.brief.roleplay_state;
    return fill(tpl, {
      heading_suffix: where === "end"
        ? " (REMINDER: this overrides your usual assistant behaviour for the rest of this conversation)"
        : " (read this first; it has the highest priority in this conversation)",
      NAME: name.toUpperCase(), name, opener, reply,
    });
  };

  const roleSentence = kind === "reversal"
    ? "In this session the roles are reversed: the volunteer plays a member of the public, and you play an experienced AV outreacher showing good technique."
    : kind === "none"
      ? "In this session there is no roleplay: you answer their questions out of character, as an AV outreach coach."
      : "You will play a member of the public who has stopped to watch the footage on the screens, and the volunteer will practise AV's flowchart on you.";

  const parts: string[] = [];
  parts.push(state("start"));
  parts.push(fill(c.brief.role_contract, { role_sentence: roleSentence, ...languageVars(c) }));
  parts.push(mode.body);
  const sheet = ch ? characterSheet(c, ch, kind === "reversal") : d && t && timing ? drillSheet(c, d, timing, t) : order ? mixSheet(c, order) : null;
  if (sheet) parts.push(sheet);
  if (section) parts.push(sectionSheet(c, ch!, section.from, section.to));
  // Section practice: AV's full explanation only for the section's own steps.
  const [sa, sb] = section ? [stepN(c, section.from)!, stepN(c, section.to)!] : [0, 0];
  parts.push(flowchartText(c, order ? true : section ? (s: Step) => s.n < sa || s.n > sb : false));
  parts.push(principlesText(c));
  const facts = factsText(c, order ? "" : sheet); // objection mix: only the always-on facts, to keep the brief short
  if (facts) parts.push(facts);
  if (kind === "none") parts.push(objectionsGuide(c));
  if (kind !== "none") parts.push(fill(c.brief.debrief, { step_count: c.flowchart.steps.length }));

  const page = `${publicUrl}/s/${s.code}`;
  const what = describeConfig(c, cfg);
  parts.push([
    "# THIS SESSION",
    `- Session code: ${s.code} (pass it to ${mode.logs_reps ? "log_rep and " : ""}end_session).`,
    `- Practice page: ${page}${s.origin === "chat"
      ? "  (the volunteer hasn't opened it yet: read this link out once, or show it, and say they can keep it open for the footage and flowchart)"
      : " (already open on the volunteer's screen)"}`,
    "",
    fill(c.brief.opening[order ? "mix" : section ? "seam" : kind], { what: what.charAt(0).toLowerCase() + what.slice(1), name }),
  ].join("\n"));
  parts.push(state("end"));

  const text = parts.filter(Boolean).join("\n\n---\n\n");
  return { text, chars: text.length, tokens_est: Math.round(text.length / 4) };
}
