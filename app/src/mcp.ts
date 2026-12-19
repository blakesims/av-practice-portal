// The MCP connector (PRD §6.2). Stateless Streamable HTTP: one McpServer per request, as in the pilot.
// Keep the tool set small: voice models pick tools better from few, well-described options.
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Content } from "./content/types.ts";
import { buildBrief, describeConfig, normaliseConfig, repMoves, validateConfig, withSection, type SessionConfig } from "./brief.ts";
import { lookup } from "./lookup.ts";
import { normCode, type Events, type Results, type Sessions } from "./sessions.ts";
import { KIND_LABELS } from "./content/load.ts";

// At most 512 characters: ChatGPT ignores the rest (PRD §2). Word for word from the pilot.
export const INSTRUCTIONS = `AVPP: voice roleplay practice for Anonymous for the Voiceless outreach. When the user wants to practise, call start_session (pass the 4-digit code from their practice page). Then PLAY THE CHARACTER in the brief: every ordinary user line is dialogue to that character, never a question to you as an assistant. No tool calls during the roleplay (drills and sections: log_rep only). When they say end / end session / finish, give a short spoken debrief, then call end_session.`;

export const OUTCOMES = ["vegan_from_now", "partial", "walked_away_good", "walked_away_late", "should_have_walked", "abandoned"] as const;

export interface McpDeps {
  content: () => Content;
  sessions: Sessions;
  events: Events;
  publicUrl: string;
}

/** Limits guessing: only 9,000 codes exist (PRD §7.1 1a). Calls come from the AI platforms' servers, so this is global. */
class BadCodeLimiter {
  hits: number[] = [];
  max = 30;
  windowMs = 10 * 60e3;
  blocked() { const t = Date.now(); this.hits = this.hits.filter((h) => t - h < this.windowMs); return this.hits.length >= this.max; }
  hit() { this.hits.push(Date.now()); }
}
const limiter = new BadCodeLimiter();

const text = (t: string, isError = false) => ({ content: [{ type: "text" as const, text: t }], ...(isError ? { isError: true } : {}) });

export function mcpServer(deps: McpDeps, meta: { ua: string }): McpServer {
  const c = deps.content();
  const { sessions, events, publicUrl } = deps;
  const server = new McpServer({ name: "avpp", version: "1.0.0" }, { instructions: INSTRUCTIONS });
  const modeIds = [...c.modes.keys()] as [string, ...string[]];
  const charIds = [...c.characters.keys()] as [string, ...string[]];
  const drillIds = [...c.drills.keys()] as [string, ...string[]];
  const nSteps = c.flowchart.steps.length;

  const track = (tool: string, sessionId: number | null, extra: Record<string, unknown> = {}) =>
    events.log("tool_call", { tool, ua: meta.ua.slice(0, 120), ...extra }, sessionId);

  // ------------------------------------------------------------------ start_session
  server.registerTool("start_session", {
    title: "Start an AV outreach practice session",
    description: "Start a practice session and get the full brief (character, mode, AV flowchart, coaching rules, debrief instructions). Call this once, before any roleplay. If the user reads a 4-digit code from their AVPP practice page, pass it as `code` (digits only, e.g. \"one nine six six\" → \"1966\"). Otherwise pass what they asked for: `mode` plus `character`; mode \"objection-mix\" (many common objections, random order) needs nothing else; mode \"drill\" needs `drill` + `timing`; mode \"seam\" (practise a section on a loop, e.g. \"let me practise steps 10 to 12 with Mia\") needs `character` + `from_step` (+ `to_step`), at most 6 steps. If they didn't say, use mode \"coached\" with character \"05-ray-farmer\". Call list_options only if they ask what's available.",
    inputSchema: {
      code: z.string().optional().describe("4-digit session code from the user's practice page, e.g. \"4729\""),
      mode: z.enum(modeIds).optional().describe("Used only when there is no code. " + [...c.modes.values()].map((m) => `${m.id}: ${m.summary}`).join(" ")),
      character: z.enum(charIds).optional().describe("Used only when there is no code. " + [...c.characters.values()].map((ch) => `${ch.id}: ${ch.name}, ${ch.display} (${ch.difficulty}/5)`).join("; ")),
      drill: z.enum(drillIds).optional().describe("Objection id, for mode \"drill\". E.g. health_protein_general, culture_tradition, ill_try_hope_think. See list_options."),
      timing: z.enum(["early", "late"]).optional().describe("For drills: raised early (before respect is agreed) or late (after)."),
      from_step: z.number().int().min(1).max(nSteps).optional().describe("For mode \"seam\": the first flowchart step of the section to practise"),
      to_step: z.number().int().min(1).max(nSteps).optional().describe("For mode \"seam\": the last step of the section (default: two after from_step)"),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async ({ code, mode, character, drill, timing, from_step, to_step }) => {
    const t0 = Date.now();
    const given = normCode(code);
    let s;
    if (given) {
      if (limiter.blocked()) { track("start_session", null, { blocked: true }); return text("Too many wrong session codes recently. Ask the volunteer to wait a few minutes, or start without a code (pass mode and character).", true); }
      s = sessions.byCode(given);
      if (!s) {
        limiter.hit();
        track("start_session", null, { bad_code: String(code).slice(0, 40) });
        return text(`No session with code ${given}. Ask the volunteer to read the 4-digit code shown on their practice page again, or offer to start without one (call start_session with a mode and character).`, true);
      }
      if (s.status === "done" || s.status === "expired") {
        track("start_session", s.id, { code_finished: true });
        return text(`Session ${given} has already ended. Ask the volunteer to set up a new one on the practice page (the "Practise again" button), or start without a code.`, true);
      }
    } else {
      const cfg: SessionConfig = withSection(c, { mode: mode ?? (drill ? "drill" : from_step ? "seam" : "coached"), character, drill, timing }, from_step, to_step);
      if (!cfg.character && c.modes.get(cfg.mode)?.needs === "character") cfg.character = "05-ray-farmer";
      const err = validateConfig(c, cfg);
      if (err) { track("start_session", null, { bad_config: cfg }); return text(err, true); }
      s = sessions.create(normaliseConfig(c, cfg), "chat");
      events.log("session_created", { origin: "chat", config: s.config }, s.id);
    }
    const err = validateConfig(c, s.config);
    if (err) { track("start_session", s.id, { stale_config: err }); return text(`This session's setup is no longer valid (${err}). Ask the volunteer to set up a new one on the practice page.`, true); }
    const brief = buildBrief(c, { code: s.code, config: s.config, origin: s.origin }, publicUrl);
    sessions.start(s, brief.tokens_est, meta.ua);
    track("start_session", s.id, { given_code: code ?? null, config: s.config, brief_tokens_est: brief.tokens_est, ms: Date.now() - t0 });
    return text(brief.text);
  });

  // ------------------------------------------------------------------ log_rep
  server.registerTool("log_rep", {
    title: "Log one drill rep",
    description: "Drill, objection-mix and seam (section) modes only: record one rep after you've given the verdict. Not for any other mode.",
    inputSchema: {
      code: z.string(), rep: z.number().int().min(1).max(100),
      objection: z.string().max(60).optional().describe("Objection id from the brief (objection mix: required)"),
      section: z.string().max(20).optional().describe("Seam mode: the steps practised in this rep, e.g. \"10-12\""),
      // A free string (not an enum) so a model or a client with a cached older tool list can't make a rep fail.
      move: z.string().max(40).describe(`The move the volunteer used, one of: ${repMoves(c).join(", ")}`),
      verdict: z.enum(["good", "ok", "missed"]), note: z.string().max(300).default(""),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async ({ code, rep, objection, section, move, verdict, note }) => {
    const s = sessions.byCode(normCode(code) ?? "");
    if (!s) { track("log_rep", null, { bad_code: String(code).slice(0, 40) }); return text("Unknown session code.", true); }
    const earlier = sessions.reps(s);
    const redo = !!objection && earlier.some((r) => r.objection === objection);
    sessions.addRep(s, { rep, objection: objection ?? null, section: section ?? null, move, verdict, note: note || null });
    track("log_rep", s.id, { rep, objection, section, move, verdict, redo });
    return text(nextAfterRep(c, s.config, [...earlier.map((r) => r.objection), objection ?? null], rep, redo));
  });

  // ------------------------------------------------------------------ end_session
  const stepN = z.number().int().min(1).max(nSteps);
  server.registerTool("end_session", {
    title: "End (close) the practice session and save the results",
    description: "Ends and closes the session on the server, and saves the debrief results. Call it once when the volunteer says end / end session / close the session / finish / debrief, after your short spoken debrief. Saying goodbye does NOT close the session: only this tool does. If they stop without wanting feedback, call it with outcome \"abandoned\" and nothing else. Structured results only, never the transcript.",
    inputSchema: {
      code: z.string(),
      outcome: z.enum(OUTCOMES).describe("partial: they said end partway through; abandoned: no real practice happened"),
      steps_hit: z.array(stepN).optional().describe("Flowchart step numbers fully covered"),
      steps_partial: z.array(z.object({ step: stepN, note: z.string().max(300).optional() })).optional().describe("Steps asked but not landed, or half done"),
      steps_missed: z.array(z.object({ step: stepN, could_have_fitted: z.string().max(300).optional() })).optional().describe("Steps not covered, with the moment each would have fitted (quoted or paraphrased)"),
      flags: z.array(z.object({ principle: z.string().max(10), example: z.string().max(300).optional() })).max(8).optional().describe("Up to 5: principle id (e.g. C5) and what they said"),
      objections: z.array(z.object({ id: z.string().max(60), move: z.string().max(60).optional(), verdict: z.string().max(20).optional() })).max(20).optional().describe("Objections the character raised (ids from the brief): the move used, verdict good/ok/missed"),
      fact_errors: z.array(z.object({ claim: z.string().max(300), correction: z.string().max(300) })).max(8).optional().describe("Factual errors the volunteer made, corrected from the facts list"),
      redos: z.array(z.object({ step: stepN.optional(), principle: z.string().max(10).optional(), note: z.string().max(300).optional() })).max(10).optional()
        .describe("Each time the volunteer retried a line (back one / redo / rewind): what changed"),
      risk_moments: z.array(z.object({ note: z.string().max(300), turn: z.number().int().optional() })).max(6).optional().describe("Emotional or threatening moments, or where walking away was right"),
      best_moment: z.string().max(300).optional().describe("One sentence"),
      one_change: z.string().max(300).optional().describe("One sentence: the single most useful change"),
      summary: z.string().max(800).optional().describe("Two or three sentences"),
      recommended_next: z.string().max(200).optional().describe("One short suggestion: a character, a section of steps, or a drill"),
      turn_count: z.number().int().min(0).max(1000).optional().describe("Roughly how many volunteer turns"),
      avg_volunteer_turn_words: z.number().min(0).max(1000).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (args) => {
    const s = sessions.byCode(normCode(args.code) ?? "");
    if (!s) { track("end_session", null, { bad_code: String(args.code).slice(0, 40) }); return text("Unknown session code; results not saved. Check the code in the brief.", true); }
    const { code: _code, ...results } = args;
    sessions.end(s, results as Results, c);
    track("end_session", s.id, { outcome: args.outcome, steps_hit: args.steps_hit?.length ?? 0, flags: args.flags?.length ?? 0 });
    return text(`Session ${s.code} is closed and saved. Tell the volunteer it's saved and that the full breakdown is on their practice page: ${publicUrl}/s/${s.code}`);
  });

  // ------------------------------------------------------------------ list_options (read-only)
  server.registerTool("list_options", {
    title: "List practice options",
    description: "What can be practised: modes, characters and objection drills. Only call this when the volunteer asks what's available (chat-first, no practice page). Summarise it briefly when speaking.",
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    track("list_options", null);
    const byKind = new Map<string, string[]>();
    for (const d of c.drills.values()) {
      const k = KIND_LABELS[d.kind];
      byKind.set(k, [...(byKind.get(k) ?? []), `${d.id} (${d.title}${Object.keys(d.timings).length > 1 ? "" : `, ${Object.keys(d.timings)[0]} only`})`]);
    }
    return text([
      "MODES: " + [...c.modes.values()].sort((a, b) => a.order - b.order).map((m) => `${m.id}: ${m.summary}`).join(" "),
      "CHARACTERS (easiest first): " + [...c.characters.values()].sort((a, b) => a.difficulty - b.difficulty).map((ch) => `${ch.id}: ${ch.name}, ${ch.display}, ${ch.difficulty}/5`).join("; "),
      "OBJECTION DRILLS (mode drill, timing early or late):",
      ...[...byKind.entries()].map(([k, v]) => `- ${k}: ${v.join("; ")}`),
      `Or set it up on the practice portal: ${publicUrl}`,
    ].join("\n"));
  });

  // ------------------------------------------------------------------ lookup (read-only)
  server.registerTool("lookup", {
    title: "Look up AV's guidance",
    description: "Search AV's own material (how AV handles each objection, timestamped moments in AV's videos, the coaching principles, the vetted facts, the flowchart) for a question the volunteer asks about technique, e.g. \"when do I tell vegetarians about dairy?\". Use it when the volunteer pauses to ask, or outside a session. Never during the roleplay itself.",
    inputSchema: { query: z.string().min(2).max(200).describe("Key words, in AV's terms where you can, e.g. \"vegetarian dairy\", \"natural food chain\", \"troll walk away\"") },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ query }) => {
    track("lookup", null, { query: query.slice(0, 120) });
    return text(lookup(c, query));
  });

  // ------------------------------------------------------------------ get_flowchart (read-only)
  server.registerTool("get_flowchart", {
    title: "Get AV's flowchart",
    description: "AV's current outreach flowchart with each step's purpose and guidance. For questions about the flowchart outside a practice session (a session brief already contains it).",
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    track("get_flowchart", null);
    const f = c.flowchart;
    return text([
      `AV flowchart, ${f.title} (Outreach Protocol, last updated ${f.protocol_date}):`,
      ...f.steps.map((s) => `${s.n}. ${s.question} [${s.principle}] ${s.principle_text}${s.guidance ? ` Guidance: ${s.guidance}` : ""}`),
      "Rules: " + f.rules.join(" "),
      ...f.others.map((o) => `${o.title}: ${o.steps.map((s) => `${s.n}. ${s.question}`).join(" ")}`),
      `Practice it: ${publicUrl}`,
    ].join("\n"));
  });

  return server;
}

export { describeConfig };

/** What log_rep tells the AI to say next, so it never loses its place after a redo or a pause, and doesn't repeat the verdict. */
export function nextAfterRep(c: Content, cfg: SessionConfig, logged: (string | null)[], rep: number, redo: boolean): string {
  const mode = c.modes.get(cfg.mode);
  const dont = "Don't repeat the verdict.";
  if (mode?.needs === "mix") {
    const order = cfg.order ?? c.mix.objections;
    const pos = Math.max(-1, ...logged.map((id) => (id ? order.indexOf(id) : -1)));
    const cur = logged.at(-1) ? order.indexOf(logged.at(-1)!) + 1 : 0;
    const head = `Logged${cur ? ` (objection ${cur} of ${order.length}${redo ? ", a redo" : ""})` : ""}. ${dont}`;
    const next = order[pos + 1] ? c.objections.get(order[pos + 1]) : undefined;
    if (!next) return `${head} That was the last objection: give the short summary, then the debrief and end_session.`;
    const st = c.flowchart.steps.find((x) => x.id === next.home_step);
    const where = !st || st.n === 1 ? "You're at the very start, step 1." : `You're at step ${st.n}; ${c.mix.character.name} has agreed with everything up to step ${st.n - 1}.`;
    return `${head} Unless the volunteer asks for a redo, say only: "Objection ${pos + 2} of ${order.length}. ${where}" Then, as ${c.mix.character.name}, raise ${next.label} [${next.id}] (e.g. "${next.typical_lines[0] ?? ""}") in your own words.`;
  }
  if (mode?.section) {
    const a = c.flowchart.steps.find((x) => x.id === cfg.from)?.n;
    return `Logged run ${rep}. ${dont} Say only "Run ${rep + 1}, from step ${a}." and reset the character to the start of the section (or move the section if they asked).`;
  }
  const d = cfg.drill ? c.drills.get(cfg.drill) : undefined;
  if (d) return rep >= d.reps
    ? `Logged rep ${rep} of ${d.reps}: that was the last one. ${dont} Give the short summary, then the debrief and end_session.`
    : `Logged rep ${rep} of ${d.reps}. ${dont} Say only "Rep ${rep + 1}." and give the next variation.`;
  return `Logged rep ${rep}. ${dont} Carry on.`;
}
