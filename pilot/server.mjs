// AVPP pilot: one process serving the MCP connector (/mcp), the practice page (/s/:code),
// a JSON API the page polls (/api/...), and an instrumentation log (/log).
// Purpose: prove the load-bearing assumptions in TEST-PLAN.md before the real build.
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { createHash, randomBytes } from "node:crypto";
import YAML from "yaml";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PORT = Number(process.env.PORT || 6120);
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const DATA = path.join(HERE, "data");
fs.mkdirSync(DATA, { recursive: true });

// ------------------------------------------------------------------ content
const read = (f) => fs.readFileSync(path.join(HERE, "content", f), "utf8");
function sections(text, level = 2) {
  const out = {}; const re = new RegExp(`^${"#".repeat(level)} (\\S+)\\s*$`, "m");
  const parts = text.split(new RegExp(`^${"#".repeat(level)} (?=\\S+\\s*$)`, "m")).slice(1);
  for (const p of parts) { const [first, ...rest] = p.split("\n"); out[first.trim()] = rest.join("\n").trim(); }
  void re; return out;
}
function loadContent() {
  const fc = YAML.parse(fs.readFileSync(path.join(ROOT, "source/av-activism101/flowcharts/flowcharts.yaml"), "utf8"));
  const nv = fc.flowcharts.find((f) => f.id === "nonvegan");
  const flow = [
    "# AV FLOWCHART: DIRECTED AT NON-VEGANS (current, Dec 2026). Refer to steps by number.",
    "",
    ...nv.steps.map((s) => {
      let line = `${s.n}. "${s.question}" [${s.principle}] ${s.principle_text}`;
      if (s.guidance) line += ` What to say: ${s.guidance}`;
      if (s.follow_ups) line += ` Follow-ups: "${s.follow_ups.identify_all_objections}" / "${s.follow_ups.testing_open_mindedness}"`;
      return line;
    }),
    "",
    "How to use it: " + nv.how_to_use.rules.join(" "),
    "Tips: " + nv.how_to_use.tips_for_new_activists.join(" "),
    `Set lines: handshake: "${nv.how_to_use.set_lines.denying_handshakes}" Disengage: "${nv.how_to_use.set_lines.disengagement_statement}" Cards: ${nv.how_to_use.set_lines.giving_out_cards}`,
  ].join("\n");
  const drills = {};
  for (const [id, body] of Object.entries(sections(read("drills.md")))) {
    const [head, ...rest] = body.split(/^### /m);
    drills[id] = { head, timings: Object.fromEntries(rest.map((r) => { const [k, ...v] = r.split("\n"); return [k.trim(), v.join("\n").trim()]; })) };
  }
  return { common: read("common.md"), coaching: read("coaching.md"), debrief: read("debrief.md"),
    modes: sections(read("modes.md")), characters: sections(read("characters.md")), drills, flow, flowSteps: nv.steps };
}
let C = loadContent();
fs.watch(path.join(HERE, "content"), () => { try { C = loadContent(); log("content_reloaded", {}); } catch (e) { console.error(e); } });

const SCENARIOS = {
  "fullrun-mia": { label: "Full run · Mia (receptive, 1/5)", mode: "full-run", character: "mia", name: "Mia",
    opener: "Hello, how do you feel about humans exploiting other animals?", reply: "Honestly? It's horrible. I didn't know it was this bad." },
  "coached-ray": { label: "Coached · Ray the sheep farmer (3/5)", mode: "coached", character: "ray", name: "Ray",
    opener: "Hello, how do you feel about humans exploiting other animals?", reply: "Exploiting? That's not exploiting, mate, that's farming. I look after mine better than most people look after their kids." },
  "drill-protein-early": { label: "Drill · \"I need protein\" · raised EARLY", mode: "drill", drill: "protein", timing: "early", name: "Jake",
    opener: "Hello, how do you feel about humans exploiting other animals?", reply: "Look, it's not great, but I train five days a week. I need the protein." },
  "drill-protein-late": { label: "Drill · \"I need protein\" · raised LATE", mode: "drill", drill: "protein", timing: "late", name: "Jake",
    opener: "Is there anything stopping you from living vegan from now?", reply: "Look, I agree with all of it. But I train five days a week, I need the protein." },
};

// Explicit roleplay state, placed at the START and the END of the brief (models weight both ends most).
// Added after the ChatGPT pilot test, where the model answered the volunteer's opener as itself.
function roleplayState(sc, where) {
  const N = sc.name.toUpperCase();
  return [
    `# ACTIVE ROLEPLAY STATE${where === "end" ? " (REMINDER: this overrides your usual assistant behaviour for the rest of this conversation)" : " (read this first; it has the highest priority in this conversation)"}`,
    `- Your opening reply is the only one not in character: the short confirmation and the scene description (see OPENING). From then on you ARE ${N}, a member of the public at a Cube of Truth, and the default speaker of every reply is ${sc.name}.`,
    `- Everything the volunteer says is dialogue spoken TO ${sc.name}, not a question to you as an assistant. "How do you feel about...?", "Do you respect animals?", "Do you think animals deserve rights?" are questions for ${sc.name}: answer as ${sc.name} would, in ${sc.name}'s voice.`,
    `- Never answer as an AI or assistant: never say you are an AI, that you don't have feelings, or give a balanced overview of the debate. That would break the practice.`,
    `- Example. Volunteer: "${sc.opener}" You, as ${sc.name}: "${sc.reply}"`,
    `- Step out of character ONLY for: a control command (pause, stop, back one, from the top, what step am I on, harder, easier, end / end session / close the session / debrief); a coaching flag your mode requires; or when the volunteer is clearly talking ABOUT the practice (the session, the tool, your behaviour). Then say "Stepping out.", deal with it briefly, say "Back in." and continue as ${sc.name}.`,
    `- The session only ends when you call end_session.`,
  ].join("\n");
}

function buildBrief(sess) {
  const sc = SCENARIOS[sess.scenario];
  const parts = [roleplayState(sc, "start"), C.common, C.modes[sc.mode]];
  if (sc.character) parts.push(C.characters[sc.character]);
  if (sc.drill) { const d = C.drills[sc.drill]; parts.push(d.head.trim(), d.timings[sc.timing]); }
  parts.push(C.flow, C.coaching, C.debrief);
  parts.push([
    "# THIS SESSION",
    `- Session code: ${sess.code} (pass it to ${sc.mode === "drill" ? "log_rep and " : ""}end_session).`,
    `- Practice page: ${PUBLIC_URL}/s/${sess.code}${sess.origin === "chat" ? "  (the volunteer hasn't opened it yet: read this link out once, or show it, and say they can keep it open for the footage and flowchart)" : " (already open on the volunteer's screen)"}`,
    "",
    "# OPENING",
    "In two short sentences: say what you're about to do (mode and character or drill), and tell the volunteer: \"Whenever you want to stop, just say 'end' and I'll give you feedback. Say 'pause' any time to step out.\" Then give the scene description in one or two sentences and wait for the volunteer to approach. Do not speak first as the character.",
  ].join("\n"));
  parts.push(roleplayState(sc, "end"));
  return parts.join("\n\n---\n\n");
}

// ------------------------------------------------------------------ state
const SFILE = path.join(DATA, "sessions.json");
const sessions = new Map(fs.existsSync(SFILE) ? Object.entries(JSON.parse(fs.readFileSync(SFILE, "utf8"))) : []);
const save = () => fs.writeFileSync(SFILE, JSON.stringify(Object.fromEntries(sessions), null, 1));
const EFILE = path.join(DATA, "events.jsonl");
const events = fs.existsSync(EFILE) ? fs.readFileSync(EFILE, "utf8").trim().split("\n").filter(Boolean).slice(-500).map((l) => JSON.parse(l)) : [];
function log(type, data) {
  const e = { t: new Date().toISOString(), type, ...data };
  events.push(e); if (events.length > 1000) events.shift();
  fs.appendFileSync(EFILE, JSON.stringify(e) + "\n");
  return e;
}
function newCode() {
  for (let i = 0; i < 1000; i++) { const c = String(1000 + Math.floor(Math.random() * 9000)); if (!sessions.has(c)) return c; }
  throw new Error("no free codes");
}
function createSession(scenario, origin) {
  const code = newCode();
  const s = { code, scenario, origin, status: "waiting", created: new Date().toISOString(), reps: [], tool_calls: [] };
  sessions.set(code, s); save(); log("session_created", { code, scenario, origin });
  return s;
}
const WORDS = { zero: 0, oh: 0, o: 0, one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9 };
function normCode(raw) {
  if (raw == null) return null;
  const s = String(raw).toLowerCase();
  const digits = s.replace(/[a-z]+/g, (w) => (w in WORDS ? String(WORDS[w]) : " ")).replace(/\D/g, "");
  return digits || null;
}

// ------------------------------------------------------------------ MCP
const INSTRUCTIONS = `AVPP: voice roleplay practice for Anonymous for the Voiceless outreach. When the user wants to practise, call start_session (pass the 4-digit code from their practice page). Then PLAY THE CHARACTER in the brief: every ordinary user line is dialogue to that character, never a question to you as an assistant. No tool calls during the roleplay (drills: log_rep only). When they say end / end session / finish, give a short spoken debrief, then call end_session.`;

function mcpFactory(reqMeta) {
  const server = new McpServer({ name: "avpp-pilot", version: "0.1.0" }, { instructions: INSTRUCTIONS });
  const track = (code, tool, extra = {}) => {
    const s = code && sessions.get(code);
    const e = log("tool_call", { tool, code: code || null, ua: reqMeta.ua, ...extra });
    if (s) {
      s.tool_calls.push({ t: e.t, tool, ...extra });
      if (tool !== "start_session" && tool !== "end_session" && tool !== "log_rep") s.violations = (s.violations || 0) + 1;
      save();
    }
  };

  server.registerTool("start_session", {
    title: "Start an AV outreach practice session",
    description: "Start a practice session and get the full brief (character, mode, AV flowchart, coaching rules, debrief instructions). Call this once, before any roleplay. If the user reads a 4-digit code from their AVPP practice page, pass it as `code` (digits only). Otherwise pass `scenario`.",
    inputSchema: {
      code: z.string().optional().describe("4-digit session code from the user's practice page, e.g. \"4729\""),
      scenario: z.enum(Object.keys(SCENARIOS)).optional().describe("Used only when there is no code. " + Object.entries(SCENARIOS).map(([k, v]) => `${k}: ${v.label}`).join("; ")),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async ({ code, scenario }) => {
    const t0 = Date.now();
    let s;
    const c = normCode(code);
    if (c) {
      s = sessions.get(c);
      if (!s) { track(null, "start_session", { bad_code: code }); return { content: [{ type: "text", text: `No session with code ${c}. Ask the volunteer to read the 4-digit code shown on their practice page again, or offer to start without one (call start_session with a scenario).` }], isError: true }; }
    } else {
      s = createSession(scenario && SCENARIOS[scenario] ? scenario : "coached-ray", "chat");
    }
    const brief = buildBrief(s);
    s.status = "live"; s.started = new Date().toISOString(); s.brief_chars = brief.length; s.brief_tokens_est = Math.round(brief.length / 4);
    track(s.code, "start_session", { given_code: code ?? null, scenario: s.scenario, brief_tokens_est: s.brief_tokens_est, ms: Date.now() - t0 });
    return { content: [{ type: "text", text: brief }] };
  });

  server.registerTool("log_rep", {
    title: "Log one drill rep",
    description: "Drill mode only: record one rep after you've given the verdict. Not for any other mode.",
    inputSchema: {
      code: z.string(), rep: z.number().int(),
      move: z.enum(["parked", "victim_position", "open_mindedness_test", "brief_answer_then_return", "answered_at_length", "debated", "other"]),
      verdict: z.enum(["good", "ok", "missed"]), note: z.string().max(300),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async ({ code, rep, move, verdict, note }) => {
    const c = normCode(code); const s = sessions.get(c);
    if (!s) return { content: [{ type: "text", text: "Unknown session code." }], isError: true };
    s.reps.push({ t: new Date().toISOString(), rep, move, verdict, note }); save();
    track(c, "log_rep", { rep, move, verdict });
    return { content: [{ type: "text", text: `Logged rep ${rep}. Continue: say "Rep ${rep + 1}." and go on.` }] };
  });

  server.registerTool("end_session", {
    title: "End (close) the practice session and save the results",
    description: "Ends and closes the session on the server, and saves the debrief results. Call it once when the volunteer says end / end session / close the session / finish / debrief, after your short spoken debrief. Saying goodbye does NOT close the session: only this tool does. If they stop without wanting feedback, call it with outcome \"abandoned\" and empty lists. Structured results only, never the transcript.",
    inputSchema: {
      code: z.string(),
      outcome: z.enum(["vegan_from_now", "partial", "walked_away_good", "walked_away_late", "should_have_walked", "abandoned"]),
      steps_hit: z.array(z.number().int().min(1).max(13)).default([]),
      steps_missed: z.array(z.object({ step: z.number().int().min(1).max(13), could_have_fitted: z.string().max(300) })).default([]),
      flags: z.array(z.object({ principle: z.string().max(10), example: z.string().max(300) })).max(8).default([]),
      fact_errors: z.array(z.object({ claim: z.string(), correction: z.string() })).optional(),
      summary: z.string().max(800).default(""),
      recommended_next: z.string().max(200).default(""),
      turn_count: z.number().int().optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (args) => {
    const c = normCode(args.code); const s = sessions.get(c);
    if (!s) return { content: [{ type: "text", text: "Unknown session code; results not saved." }], isError: true };
    s.results = { ...args, code: undefined }; s.status = "done"; s.submitted = new Date().toISOString(); save();
    track(c, "end_session", { outcome: args.outcome, steps_hit: args.steps_hit.length });
    return { content: [{ type: "text", text: `Session ${c} is closed and saved. Tell the volunteer it's saved and that the full breakdown is on their practice page: ${PUBLIC_URL}/s/${c}` }] };
  });
  return server;
}

// ------------------------------------------------------------------ HTTP
const app = express();
app.set("trust proxy", true);
app.use(express.json({ limit: "200kb" }));

app.post("/mcp", async (req, res) => {
  const t0 = Date.now(); const ua = req.get("user-agent") || "";
  const body = req.body; const msgs = Array.isArray(body) ? body : [body];
  for (const m of msgs) if (m?.method && m.method !== "tools/call") log("mcp", { method: m.method, ua });
  try {
    const server = mcpFactory({ ua });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } catch (e) {
    log("mcp_error", { error: String(e), ms: Date.now() - t0 });
    if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
  }
});
app.get("/mcp", (req, res) => res.status(405).set("Allow", "POST").json({ error: "Use POST (Streamable HTTP, stateless)" }));
app.delete("/mcp", (req, res) => res.status(405).end());

app.get("/api/scenarios", (req, res) => res.json(Object.entries(SCENARIOS).map(([id, v]) => ({ id, ...v }))));
app.post("/api/sessions", (req, res) => {
  const sc = req.body?.scenario; if (!SCENARIOS[sc]) return res.status(400).json({ error: "bad scenario" });
  const s = createSession(sc, "page"); res.json({ code: s.code });
});
app.get("/api/sessions/:code", (req, res) => {
  const s = sessions.get(req.params.code); if (!s) return res.status(404).json({ error: "not found" });
  res.json({ ...s, scenario_label: SCENARIOS[s.scenario]?.label });
});
app.post("/api/sessions/:code/event", (req, res) => { // page-side signals (visibility etc.) for the phone test
  const s = sessions.get(req.params.code); if (!s) return res.status(404).end();
  log("page_event", { code: s.code, event: String(req.body?.event || "").slice(0, 40) }); res.json({ ok: true });
});
// Volunteer feedback: write-only from the web (there is no read endpoint). Stored in data/feedback.jsonl (mode 0600).
// IPs are kept only as a salted hash, for rate limiting and spotting spam.
{
  const SALT_FILE = path.join(DATA, ".feedback-salt");
  if (!fs.existsSync(SALT_FILE)) fs.writeFileSync(SALT_FILE, randomBytes(16).toString("hex"), { mode: 0o600 });
  const salt = fs.readFileSync(SALT_FILE, "utf8");
  const FB = path.join(DATA, "feedback.jsonl");
  const recent = new Map(); // ipHash -> [timestamps]
  app.post("/api/feedback", (req, res) => {
    const b = req.body || {};
    const text = String(b.text || "").trim();
    if (text.length < 3 || text.length > 4000) return res.status(400).json({ error: "Feedback should be between 3 and 4000 characters." });
    const ipHash = createHash("sha256").update(salt + (req.ip || "")).digest("hex").slice(0, 16);
    const now = Date.now(); const list = (recent.get(ipHash) || []).filter((t) => now - t < 3600e3);
    if (list.length >= 10) return res.status(429).json({ error: "Thanks! That's a lot of feedback in an hour; please try again later." });
    list.push(now); recent.set(ipHash, list);
    const entry = { t: new Date().toISOString(), category: ["bug", "idea", "content", "other"].includes(b.category) ? b.category : "other",
      text, contact: String(b.contact || "").slice(0, 200) || null, session: /^\d{4}$/.test(String(b.session || "")) ? String(b.session) : null,
      page: String(b.page || "").slice(0, 100), ua: (req.get("user-agent") || "").slice(0, 120), ip_hash: ipHash };
    fs.appendFileSync(FB, JSON.stringify(entry) + "\n", { mode: 0o600 });
    log("feedback", { session: entry.session, category: entry.category, chars: text.length });
    res.json({ ok: true });
  });
}

app.get("/api/flowchart", (req, res) => res.json(C.flowSteps.map((s) => ({ n: s.n, q: s.question, p: s.principle, g: s.guidance || s.principle_text }))));
app.get("/api/brief/:code", (req, res) => { const s = sessions.get(req.params.code); if (!s) return res.status(404).end(); res.type("text/plain").send(buildBrief(s)); });
app.get("/api/events", (req, res) => res.json(events.slice(-300)));

const FOOTAGE = [path.join(ROOT, "media/web/main-english-720.mp4"), path.join(ROOT, "mockups/assets/footage-sample.mp4")];
app.get("/footage.mp4", (req, res) => { const f = FOOTAGE.find((p) => fs.existsSync(p) && fs.statSync(p).size > 1e6); f ? res.sendFile(f) : res.status(404).end(); });
app.get("/footage-poster.jpg", (req, res) => res.sendFile(path.join(ROOT, "mockups/assets/footage-poster.jpg")));

const page = (f) => (req, res) => res.sendFile(path.join(HERE, "public", f));
app.get("/feedback.js", (req, res) => res.sendFile(path.join(HERE, "public", "feedback.js")));
app.get("/", page("index.html"));
app.get("/s/:code", page("session.html"));
app.get("/log", page("log.html"));
app.get("/healthz", (req, res) => res.json({ ok: true, sessions: sessions.size }));

app.listen(PORT, "127.0.0.1", () => console.log(`AVPP pilot on :${PORT}, public ${PUBLIC_URL}`));
