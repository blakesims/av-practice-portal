// MCP smoke test against a real server process: page-first start → log_rep → end_session, bad code, chat-first.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const PORT = 17000 + Math.floor(Math.random() * 2000);
const BASE = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "avpp-test-"));
let proc: ChildProcess;
let client: Client;

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  return { text: r.content?.[0]?.text as string, isError: !!r.isError };
};
const api = async (p: string, init?: RequestInit) => fetch(BASE + p, { headers: { "content-type": "application/json" }, ...init });

before(async () => {
  proc = spawn(process.execPath, ["src/server.ts"], {
    cwd: path.resolve(import.meta.dirname, ".."),
    env: { ...process.env, PORT: String(PORT), PUBLIC_URL: "https://avpp.test", AVPP_DB: path.join(tmp, "t.sqlite") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let err = "";
  proc.stderr!.on("data", (d) => (err += d));
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(BASE + "/healthz")).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
    if (i === 99) throw new Error("server didn't start: " + err);
  }
  client = new Client({ name: "smoke", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(BASE + "/mcp")));
});

after(async () => {
  await client?.close();
  proc?.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("tools are listed with the right read-only hints", async () => {
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["end_session", "get_flowchart", "list_options", "log_rep", "lookup", "start_session"]);
  for (const t of tools) assert.equal(!!t.annotations?.readOnlyHint, ["list_options", "get_flowchart", "lookup"].includes(t.name), t.name);
  const end = tools.find((t) => t.name === "end_session")!;
  assert.match(end.description!, /end session/);
  assert.match(end.description!, /goodbye does NOT close/);
});

test("server instructions fit ChatGPT's 512 characters", () => {
  const ins = client.getInstructions() ?? "";
  assert.ok(ins.length > 100 && ins.length <= 512, `${ins.length} chars`);
});

test("page-first drill: start with a spoken code, log reps, end, page shows the debrief", async () => {
  const r = await api("/api/sessions", { method: "POST", body: JSON.stringify({ mode: "drill", drill: "health_protein_general", timing: "late" }) });
  const { code } = await r.json();
  assert.match(code, /^\d{4}$/);
  assert.equal((await (await api(`/api/sessions/${code}`)).json()).status, "waiting");

  const spoken = code.split("").map((d: string) => ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][+d]).join(" ");
  const start = await call("start_session", { code: spoken });
  assert.equal(start.isError, false, start.text);
  assert.ok(start.text.startsWith("# ACTIVE ROLEPLAY STATE"));
  assert.ok(start.text.includes(`Session code: ${code}`));
  assert.equal((await (await api(`/api/sessions/${code}`)).json()).status, "live");

  assert.equal((await call("log_rep", { code, rep: 1, move: "test_open_mind", verdict: "good", note: "If protein wasn't an issue..." })).isError, false);
  assert.equal((await call("log_rep", { code, rep: 2, move: "answered_at_length", verdict: "missed" })).isError, false);

  const end = await call("end_session", {
    code, outcome: "partial", steps_hit: [10], steps_missed: [{ step: 11, could_have_fitted: "after he said he'd try" }],
    flags: [{ principle: "C9", example: "listed protein sources" }], objections: [{ id: "health_protein_general", move: "test_open_mind", verdict: "good" }],
    summary: "Good test, then drifted into the how.",
  });
  assert.equal(end.isError, false, end.text);
  assert.match(end.text, new RegExp(`https://avpp.test/s/${code}`));

  const view = await (await api(`/api/sessions/${code}`)).json();
  assert.equal(view.status, "done");
  assert.equal(view.reps.length, 2);
  assert.equal(view.results.outcome, "partial");
  assert.equal(view.results.flags[0].name, "Don't take the bait into the how or your own story");
  assert.equal(view.results.objections[0].label, "Health / protein");
  assert.ok(view.timeline.length >= 4);

  const again = await call("start_session", { code });
  assert.equal(again.isError, true, "a finished code can't be restarted");
});

test("objection mix: reps carry the objection, the page shows labels, the order is revealed after the debrief", async () => {
  const { code } = await (await api("/api/sessions", { method: "POST", body: JSON.stringify({ mode: "objection-mix" }) })).json();
  const start = await call("start_session", { code });
  assert.equal(start.isError, false, start.text);
  assert.match(start.text, /# OBJECTION MIX: \d+ OBJECTIONS/);
  assert.equal((await call("log_rep", { code, rep: 1, objection: "culture_tradition", move: "victims_position", verdict: "good" })).isError, false);
  assert.equal((await call("log_rep", { code, rep: 2, objection: "culture_tradition", move: "victims_position", verdict: "good", note: "redo" })).isError, false);
  let view = await (await api(`/api/sessions/${code}`)).json();
  assert.equal(view.reps[0].label, "Culture / tradition");
  assert.equal(view.mix.order, undefined, "order hidden during the session");
  await call("end_session", { code, outcome: "partial", objections: [{ id: "culture_tradition", move: "victims_position", verdict: "good" }] });
  view = await (await api(`/api/sessions/${code}`)).json();
  assert.ok(view.mix.order.length >= 10);
});

test("practise a section from chat: steps by number, reps carry the section, redos are saved", async () => {
  const start = await call("start_session", { mode: "seam", character: "01-mia-receptive", from_step: 10, to_step: 12 });
  assert.equal(start.isError, false, start.text);
  assert.match(start.text, /# SECTION: STEPS 10 TO 12/);
  const code = start.text.match(/Session code: (\d{4})/)![1];
  assert.equal((await call("log_rep", { code, rep: 1, section: "10-12", move: "victims_position", verdict: "ok" })).isError, false);
  await call("end_session", { code, outcome: "partial", steps_hit: [10, 11], steps_partial: [{ step: 12, note: "accepted 'I'll try'" }], redos: [{ step: 12, principle: "C10", note: "second try used the victims' position" }] });
  const view = await (await api(`/api/sessions/${code}`)).json();
  assert.deepEqual(view.section, { from: 10, to: 12 });
  assert.equal(view.reps[0].section, "10-12");
  assert.equal(view.results.redos[0].step, 12);
  const big = await call("start_session", { mode: "seam", character: "01-mia-receptive", from_step: 1, to_step: 13 });
  assert.equal(big.isError, true, "a whole-flowchart section is refused with a hint");
});

test("a page session can be restarted from its stored config (Practise again)", async () => {
  const { code } = await (await api("/api/sessions", { method: "POST", body: JSON.stringify({ mode: "seam", character: "05-ray-farmer", from_step: 4 }) })).json();
  const v = await (await api(`/api/sessions/${code}`)).json();
  const again = await (await api("/api/sessions", { method: "POST", body: JSON.stringify(v.config) })).json();
  assert.match(again.code ?? "", /^\d{4}$/, JSON.stringify(again));
});

test("objection mix: log_rep says what comes next, keeps its place through redos, and never says rep numbers", async () => {
  const { code } = await (await api("/api/sessions", { method: "POST", body: JSON.stringify({ mode: "objection-mix" }) })).json();
  await call("start_session", { code });
  const order: string[] = (await (await api(`/api/sessions/${code}`)).json()).config.order;
  const n = order.length;
  let r = await call("log_rep", { code, rep: 1, objection: order[0], move: "victims_position", verdict: "ok" });
  assert.match(r.text, new RegExp(`Objection 2 of ${n}\\.`));
  assert.match(r.text, new RegExp(`\\[${order[1]}\\]`));
  assert.match(r.text, /Don't repeat the verdict/);
  r = await call("log_rep", { code, rep: 2, objection: order[0], move: "choice_contrast", verdict: "good" });
  assert.match(r.text, /a redo/);
  assert.match(r.text, new RegExp(`Objection 2 of ${n}\\.`), "after a redo, the next one is still objection 2");
  r = await call("log_rep", { code, rep: 3, objection: order[1], move: "victims_position", verdict: "good" });
  assert.match(r.text, new RegExp(`Objection 3 of ${n}\\..*\\[${order[2]}\\]`));
  const view = await (await api(`/api/sessions/${code}`)).json();
  assert.equal(view.reps[1].redo, true);
  assert.equal(view.reps[1].prev, "ok");
});

test("lookup answers technique questions from AV's material", async () => {
  const r = await call("lookup", { query: "when do I tell vegetarians about dairy?" });
  assert.equal(r.isError, false);
  assert.match(r.text.split("\n")[1], /I'm already vegetarian/);
});

test("a wrong code is an error that tells the model what to do", async () => {
  const r = await call("start_session", { code: "0000" });
  assert.equal(r.isError, true);
  assert.match(r.text, /read the 4-digit code/);
});

test("chat-first: no code creates a session and the brief carries the page link", async () => {
  const r = await call("start_session", { mode: "full-run", character: "01-mia-receptive" });
  assert.equal(r.isError, false, r.text);
  const code = r.text.match(/Session code: (\d{4})/)![1];
  assert.match(r.text, new RegExp(`https://avpp.test/s/${code} +\\(the volunteer hasn't opened it yet`));
  const view = await (await api(`/api/sessions/${code}`)).json();
  assert.equal(view.origin, "chat");
  assert.equal(view.status, "live");
  const end = await call("end_session", { code, outcome: "abandoned" });
  assert.equal(end.isError, false, "a quick stop with only an outcome still closes the session");
});

test("chat-first with nothing specified defaults to coached Ray", async () => {
  const r = await call("start_session", {});
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /# CHARACTER: RAY/);
  assert.match(r.text, /# MODE: COACHED/);
});

test("read-only tools answer", async () => {
  assert.match((await call("list_options")).text, /OBJECTION DRILLS/);
  assert.match((await call("get_flowchart")).text, /13\. Opportunities/);
});

test("feedback is stored, not readable, and validated", async () => {
  assert.equal((await api("/api/feedback", { method: "POST", body: JSON.stringify({ category: "idea", text: "More characters please" }) })).status, 200);
  assert.equal((await api("/api/feedback", { method: "POST", body: JSON.stringify({ text: "x" }) })).status, 400);
  assert.equal((await api("/api/feedback")).status, 404);
});

test("bad page setups are rejected", async () => {
  assert.equal((await api("/api/sessions", { method: "POST", body: JSON.stringify({ mode: "coached" }) })).status, 400);
});
