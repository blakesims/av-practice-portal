// AVPP app: one process serving the MCP connector (/mcp), the portal pages, the JSON API the
// practice page polls, footage, and private feedback storage.
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { loadContent, repoRoot, ContentError, KIND_LABELS } from "./content/load.ts";
import type { Content } from "./content/types.ts";
import { openDb, metaGet, metaSet } from "./db.ts";
import { Sessions, Events, type Session } from "./sessions.ts";
import { mcpServer } from "./mcp.ts";
import { describeConfig, normaliseConfig, validateConfig, buildBrief, withSection, type SessionConfig } from "./brief.ts";

const ROOT = repoRoot();
const APP = path.join(ROOT, "app");
const PORT = Number(process.env.PORT || 6121);
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const DB_FILE = process.env.AVPP_DB || path.join(APP, "data", "avpp.sqlite");
const LIVE_TIMEOUT_MIN = 90; // page shows "no debrief arrived" after this long live

// ------------------------------------------------------------------ content (hot reload)
let content: Content = loadContent(ROOT);
for (const w of content.warnings) console.warn(`content warning: ${w}`);
const db = openDb(DB_FILE);
const sessions = new Sessions(db);
const events = new Events(db);

function reload() {
  try {
    content = loadContent(ROOT);
    events.log("content_reloaded", { warnings: content.warnings.length });
    console.log(`content reloaded (${content.warnings.length} warnings)`);
  } catch (e) {
    const msg = e instanceof ContentError ? e.errors.join("; ") : String(e);
    events.log("content_reload_failed", { error: msg.slice(0, 2000) });
    console.error(`content reload FAILED, keeping the last good content:\n${msg}`);
  }
}
let timer: NodeJS.Timeout | undefined;
const watchPaths = [path.join(ROOT, "content"), path.join(ROOT, "source", "derived"), path.join(ROOT, "source", "av-activism101", "flowcharts")];
for (const p of watchPaths) {
  try { fs.watch(p, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(reload, 400); }); } catch { /* watching is best effort */ }
}

// ------------------------------------------------------------------ views
const stepView = (c: Content, n: number) => c.flowchart.steps.find((s) => s.n === n);
const momentView = (c: Content, id: string | undefined) => {
  const m = id ? c.moments.get(id) : undefined;
  return m ? { id: m.id, title: m.title, start: m.start, url: m.url, what: m.what_happens, quote: m.quote, why: m.why_useful } : null;
};

function sessionView(c: Content, s: Session) {
  const cfg = s.config;
  const mode = c.modes.get(cfg.mode);
  const ch = cfg.character ? c.characters.get(cfg.character) : undefined;
  const d = cfg.drill ? c.drills.get(cfg.drill) : undefined;
  const t = d && cfg.timing ? d.timings[cfg.timing] : undefined;
  const r = s.results;
  const minutesLive = s.started_at ? (Date.now() - Date.parse(s.started_at)) / 60e3 : 0;
  const view: any = {
    code: s.code, status: s.status, origin: s.origin,
    timed_out: s.status === "live" && minutesLive > LIVE_TIMEOUT_MIN,
    created_at: s.created_at, started_at: s.started_at, ended_at: s.ended_at, brief_tokens: s.brief_tokens,
    label: describeConfig(c, cfg), config: cfg,
    mode: mode && { id: mode.id, title: mode.title, summary: mode.summary, logs_reps: mode.logs_reps, roleplay: mode.roleplay },
    character: ch && { id: ch.id, name: ch.name, display: ch.display, difficulty: ch.difficulty, archetype: ch.archetype, scene: ch.scene },
    drill: d && t && {
      id: d.id, title: d.title, kind: KIND_LABELS[d.kind], timing: cfg.timing, reps: d.reps, character: d.character.name, scene: t.scene,
      start_step: c.flowchart.steps.find((x) => x.id === t.start_step)?.n, agreed: t.already_agreed.map((id) => c.flowchart.steps.find((x) => x.id === id)?.n).filter(Boolean),
      example: momentView(c, d.moments[0]),
    },
    mix: mode?.needs === "mix" ? {
      title: c.mix.title, character: c.mix.character.name, count: (cfg.order ?? []).length,
      // The order stays hidden until the debrief, so the objections are a surprise.
      order: s.results ? (cfg.order ?? []).map((id) => ({ id, label: c.objections.get(id)?.label ?? id, kind: KIND_LABELS[c.objections.get(id)?.kind ?? "moral_excuse"], watch: momentView(c, c.objections.get(id)?.moments[0]) })) : undefined,
    } : undefined,
    section: mode?.section ? { from: c.flowchart.steps.find((x) => x.id === cfg.from)?.n, to: c.flowchart.steps.find((x) => x.id === cfg.to)?.n } : undefined,
    // A rep is a redo when an earlier rep in this session was the same objection; prev = that earlier verdict.
    reps: sessions.reps(s).map((r, i, all) => {
      const before = r.objection ? all.slice(0, i).filter((x) => x.objection === r.objection) : [];
      return { ...r, label: r.objection ? c.objections.get(r.objection)?.label ?? r.objection : null, redo: before.length > 0, prev: before.at(-1)?.verdict ?? null };
    }),
    timeline: events.forSession(s.id).filter((e) => e.type === "tool_call").map((e) => ({ t: e.t, tool: e.tool })),
  };
  if (r) {
    // Character sheet revealed after the debrief (kept hidden during the session so objections stay a surprise).
    if (ch) view.character.objections = ch.objections.map((o) => ({ at: o.at, line: o.line }));
    view.results = {
      ...r,
      steps_partial: (r.steps_partial ?? []).map((p) => ({ ...p, watch: momentView(c, stepView(c, p.step)?.moments[0]) })),
      steps_missed: (r.steps_missed ?? []).map((m) => ({ ...m, watch: momentView(c, stepView(c, m.step)?.moments[0]) })),
      flags: (r.flags ?? []).map((f) => {
        const p = c.principles.find((x) => x.id === f.principle.toUpperCase());
        const mom = [...c.moments.values()].find((m) => m.principles.includes(f.principle.toUpperCase()) && m.strength === "strong");
        return { ...f, name: p?.name, watch: momentView(c, mom?.id) };
      }),
      objections: (r.objections ?? []).map((o) => {
        const ob = c.objections.get(o.id);
        return { ...o, label: ob?.label ?? o.id, watch: momentView(c, ob?.moments[0]) };
      }),
    };
  }
  return view;
}

// ------------------------------------------------------------------ app
const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");
app.use(express.json({ limit: "200kb" }));

app.post("/mcp", async (req, res) => {
  const t0 = Date.now();
  const ua = req.get("user-agent") || "";
  const msgs = Array.isArray(req.body) ? req.body : [req.body];
  for (const m of msgs) if (m?.method && m.method !== "tools/call" && m.method !== "notifications/initialized") events.log("mcp", { method: m.method, ua: ua.slice(0, 120) });
  try {
    const server = mcpServer({ content: () => content, sessions, events, publicUrl: PUBLIC_URL }, { ua });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    events.log("mcp_error", { error: String(e).slice(0, 500), ms: Date.now() - t0 });
    if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
  }
});
app.get("/mcp", (_req, res) => { res.status(405).set("Allow", "POST").json({ error: "Use POST (Streamable HTTP, stateless)" }); });
app.delete("/mcp", (_req, res) => { res.status(405).end(); });

// What can be practised (home page picker).
app.get("/api/options", (_req, res) => {
  const c = content;
  res.json({
    modes: [...c.modes.values()].sort((a, b) => a.order - b.order).map((m) => ({ id: m.id, title: m.title, summary: m.summary, needs: m.needs, section: m.section, archetypes: m.archetypes })),
    steps: c.flowchart.steps.map((s) => ({ n: s.n, short: s.short, question: s.question })),
    characters: [...c.characters.values()].sort((a, b) => a.difficulty - b.difficulty || a.id.localeCompare(b.id))
      .map((ch) => ({ id: ch.id, name: ch.name, display: ch.display, difficulty: ch.difficulty, archetype: ch.archetype })),
    drills: [...c.drills.values()].map((d) => ({ id: d.id, title: d.title, kind: d.kind, kind_label: KIND_LABELS[d.kind], timings: Object.keys(d.timings), auto: d.auto, sample: d.variations[0] }))
      .sort((a, b) => a.kind.localeCompare(b.kind) || Number(a.auto) - Number(b.auto) || a.title.localeCompare(b.title)),
    kinds: KIND_LABELS,
    protocol_date: c.flowchart.protocol_date,
  });
});

app.post("/api/sessions", (req, res) => {
  const b = req.body ?? {};
  const cfg: SessionConfig = withSection(content, { mode: String(b.mode ?? ""), character: b.character || undefined, drill: b.drill || undefined, timing: b.timing || undefined,
    from: typeof b.from === "string" ? b.from : undefined, to: typeof b.to === "string" ? b.to : undefined }, b.from_step, b.to_step);
  const err = validateConfig(content, cfg);
  if (err) { res.status(400).json({ error: err }); return; }
  const s = sessions.create(normaliseConfig(content, cfg), "page");
  events.log("session_created", { origin: "page", config: s.config }, s.id);
  res.json({ code: s.code });
});

// Unknown-code lookups are rate limited per IP, so codes can't be enumerated quickly.
const lookups = new Map<string, number[]>();
app.get("/api/sessions/:code", (req, res) => {
  const s = /^\d{4}$/.test(req.params.code) ? sessions.byCode(req.params.code) : null;
  if (!s) {
    const ip = req.ip ?? "", t = Date.now();
    const l = (lookups.get(ip) ?? []).filter((x) => t - x < 10 * 60e3);
    l.push(t); lookups.set(ip, l);
    res.status(l.length > 40 ? 429 : 404).json({ error: l.length > 40 ? "Too many lookups; try again later." : "No session with that code (codes last 24 hours)." });
    return;
  }
  res.json(sessionView(content, s));
});

app.post("/api/sessions/:code/event", (req, res) => { // page-side signals (visibility), for the phone-only test (T5)
  const s = sessions.byCode(req.params.code);
  if (!s) { res.status(404).end(); return; }
  events.log("page_event", { event: String(req.body?.event || "").slice(0, 40) }, s.id);
  res.json({ ok: true });
});

app.get("/api/brief/:code", (req, res) => { // for debugging and the no-MCP fallback ("copy this brief into any AI chat")
  const s = sessions.byCode(req.params.code);
  if (!s || validateConfig(content, s.config)) { res.status(404).end(); return; }
  res.type("text/plain").send(buildBrief(content, { code: s.code, config: s.config, origin: s.origin }, PUBLIC_URL).text);
});

app.get("/api/flowchart", (_req, res) => {
  const c = content, f = c.flowchart;
  res.json({
    title: f.title, protocol_date: f.protocol_date, rules: f.rules, set_lines: f.set_lines,
    steps: f.steps.map((s) => ({
      id: s.id, n: s.n, question: s.question, short: s.short, principle: s.principle, principle_text: s.principle_text,
      guidance: s.guidance, follow_ups: s.follow_ups, done_when: s.done_when,
      moments: s.moments.slice(0, 2).map((id) => momentView(c, id)),
    })),
  });
});

app.get("/api/events", (_req, res) => { res.json(events.recent(300)); });

// ------------------------------------------------------------------ feedback (write-only from the web)
{
  let salt = metaGet(db, "feedback_salt");
  if (!salt) { salt = randomBytes(16).toString("hex"); metaSet(db, "feedback_salt", salt); }
  const recent = new Map<string, number[]>();
  const CATS = ["bug", "idea", "content", "other"];
  app.post("/api/feedback", (req, res) => {
    const b = req.body || {};
    const text = String(b.text || "").trim();
    if (text.length < 3 || text.length > 4000) { res.status(400).json({ error: "Feedback should be between 3 and 4000 characters." }); return; }
    const ipHash = createHash("sha256").update(salt + (req.ip || "")).digest("hex").slice(0, 16);
    const t = Date.now();
    const list = (recent.get(ipHash) || []).filter((x) => t - x < 3600e3);
    if (list.length >= 10) { res.status(429).json({ error: "Thanks! That's a lot of feedback in an hour; please try again later." }); return; }
    list.push(t); recent.set(ipHash, list);
    const session = /^\d{4}$/.test(String(b.session || "")) ? String(b.session) : null;
    db.prepare("INSERT INTO feedback(t, category, text, contact, session_code, page, ua, ip_hash) VALUES(?, ?, ?, ?, ?, ?, ?, ?)").run(
      new Date().toISOString(), CATS.includes(b.category) ? b.category : "other", text, String(b.contact || "").slice(0, 200) || null,
      session, String(b.page || "").slice(0, 100), (req.get("user-agent") || "").slice(0, 120), ipHash);
    events.log("feedback", { session, chars: text.length });
    res.json({ ok: true });
  });
}

// ------------------------------------------------------------------ footage
app.get("/api/reels", (_req, res) => {
  res.json(content.reels.filter((r) => fs.existsSync(r.path)).map((r) => ({ id: r.id, label: r.label, note: r.note, url: `/footage/${r.id}.mp4` })));
});
app.get("/footage/:id.mp4", (req, res) => {
  const r = content.reels.find((x) => x.id === req.params.id);
  if (!r || !fs.existsSync(r.path)) { res.status(404).end(); return; }
  res.sendFile(r.path, { maxAge: "7d" }); // express handles Range requests
});
app.get("/footage-poster.jpg", (_req, res) => { res.sendFile(path.join(ROOT, "mockups", "assets", "footage-poster.jpg"), { maxAge: "7d" }); });

// ------------------------------------------------------------------ pages
const PUB = path.join(APP, "public");
// Cloudflare tells browsers to keep /assets for hours whatever we send, so pages link each asset with
// ?v=<its last change time>: a changed file gets a new URL and every browser fetches it at once.
const assetVersion = (name: string) => { try { return Math.round(fs.statSync(path.join(PUB, "assets", name)).mtimeMs).toString(36); } catch { return "0"; } };
const page = (f: string) => (_req: express.Request, res: express.Response) => {
  const html = fs.readFileSync(path.join(PUB, f), "utf8").replace(/(["'])\/assets\/([\w.-]+\.(?:js|css))\1/g, (_m, q, name) => `${q}/assets/${name}?v=${assetVersion(name)}${q}`);
  res.set("Cache-Control", "no-cache").type("html").send(html);
};
app.use("/assets", express.static(path.join(PUB, "assets"), { maxAge: 0 }));
app.get("/", page("index.html"));
app.get("/s/:code", page("session.html"));
app.get("/log", page("log.html"));
app.get("/healthz", (_req, res) => { res.json({ ok: true, content_loaded_at: content.loaded_at, protocol: content.flowchart.protocol_date }); });

app.listen(PORT, "127.0.0.1", () => console.log(`AVPP app on :${PORT}, public ${PUBLIC_URL}`));
