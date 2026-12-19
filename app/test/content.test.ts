import { test } from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadContent, normalise } from "../src/content/load.ts";
import { buildBrief, fill, validateConfig, normaliseConfig, withSection, repMoves, type SessionConfig } from "../src/brief.ts";
import { normCode } from "../src/sessions.ts";

const c = loadContent();

test("content loads with no errors", () => {
  assert.equal(c.flowchart.steps.length, 13);
  assert.ok(c.characters.size >= 8);
  assert.ok(c.drills.size >= c.objections.size);
  assert.deepEqual([...c.modes.keys()].sort(), ["coached", "drill", "free-chat", "full-run", "objection-mix", "rewind", "role-reversal", "seam", "walk-away"]);
});

test("every AV step is matched by a coaching entry, numbers come from AV", () => {
  assert.deepEqual(c.flowchart.steps.map((s) => s.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  assert.equal(c.flowchart.steps[9].id, "s10_stopping");
  assert.match(c.flowchart.steps[9].question, /anything stopping you/);
  assert.equal(c.warnings.filter((w) => w.startsWith("flowchart")).length, 0);
});

test("spoken codes become digits", () => {
  assert.equal(normCode("one nine six six"), "1966");
  assert.equal(normCode("4 7 two nine"), "4729");
  assert.equal(normCode("Start AVPP session 1234"), "1234");
  assert.equal(normCode(undefined), null);
});

test("fill throws on unknown placeholders", () => {
  assert.equal(fill("Hi {{name}}", { name: "Ray" }), "Hi Ray");
  assert.throws(() => fill("Hi {{nmae}}", { name: "Ray" }));
});

function allConfigs(): SessionConfig[] {
  const out: SessionConfig[] = [];
  for (const m of c.modes.values()) {
    if (m.needs === "character") for (const ch of c.characters.values()) { if (!m.archetypes || m.archetypes.includes(ch.archetype)) for (const r of m.section ? [{ from: c.flowchart.steps[9].id, to: c.flowchart.steps[11].id }] : [{}]) out.push({ mode: m.id, character: ch.id, ...r }); }
    else if (m.needs === "drill") for (const d of c.drills.values()) for (const t of Object.keys(d.timings)) out.push({ mode: m.id, drill: d.id, timing: t as "early" | "late" });
    else if (m.needs === "mix") out.push({ mode: m.id, order: c.mix.objections });
    else out.push({ mode: m.id });
  }
  return out;
}

test("every brief builds, opens and closes with the roleplay state, and stays under the limit", () => {
  for (const cfg of allConfigs()) {
    assert.equal(validateConfig(c, cfg), null, JSON.stringify(cfg));
    const b = buildBrief(c, { code: "1234", config: normaliseConfig(c, cfg), origin: "page" }, "https://x.test");
    assert.ok(b.tokens_est < 6500, `${JSON.stringify(cfg)}: ~${b.tokens_est} tokens`);
    assert.doesNotMatch(b.text, /\{\{\w+\}\}/, "unfilled placeholder");
    assert.match(b.text, /Session code: 1234/);
    if (cfg.mode !== "free-chat") {
      assert.ok(b.text.startsWith("# ACTIVE ROLEPLAY STATE"), JSON.stringify(cfg));
      assert.match(b.text.slice(-3000), /# ACTIVE ROLEPLAY STATE \(REMINDER/);
      assert.match(b.text, /end_session/);
    }
  }
});

test("character brief carries the worked example reply and the P5 opening line", () => {
  const b = buildBrief(c, { code: "4321", config: { mode: "coached", character: "05-ray-farmer" }, origin: "page" }, "https://x.test").text;
  const ray = c.characters.get("05-ray-farmer")!;
  assert.ok(b.includes(`You, as Ray: "${ray.example_reply}"`));
  assert.ok(b.includes("Whenever you want to stop, just say 'end' and I'll give you feedback. Say 'pause' any time to step out."));
  assert.ok(b.includes("Do you feel that there is anything stopping you from living vegan from now?"));
});

test("chat-first brief tells the model to read out the page link", () => {
  const b = buildBrief(c, { code: "4321", config: { mode: "full-run", character: "01-mia-receptive" }, origin: "chat" }, "https://x.test").text;
  assert.match(b, /https:\/\/x\.test\/s\/4321 +\(the volunteer hasn't opened it yet/);
});

test("drill brief uses the drill's character and timing", () => {
  const b = buildBrief(c, { code: "1111", config: { mode: "drill", drill: "health_protein_general", timing: "early" }, origin: "page" }, "https://x.test").text;
  assert.match(b, /# DRILL: .*PROTEIN.*raised EARLY/);
  assert.match(b, /log_rep and end_session/);
});

test("objection mix: every common objection, shuffled per session, in the brief in that order", () => {
  const a = normaliseConfig(c, { mode: "objection-mix" });
  assert.deepEqual([...a.order!].sort(), [...c.mix.objections].sort());
  const orders = new Set(Array.from({ length: 5 }, () => normaliseConfig(c, { mode: "objection-mix" }).order!.join()));
  assert.ok(orders.size > 1, "order should vary between sessions");
  const b = buildBrief(c, { code: "2222", config: a, origin: "page" }, "https://x.test").text;
  const pos = a.order!.map((id) => b.indexOf(`[${id}]`));
  assert.ok(pos.every((p) => p > 0), "every objection is in the brief");
  assert.deepEqual(pos, [...pos].sort((x, y) => x - y), "in the session's order");
  assert.match(b, /"redo"/);
});

test("practise a section: starts warmed up at the first step, sections are capped", () => {
  const cfg = normaliseConfig(c, withSection(c, { mode: "seam", character: "01-mia-receptive" }, 10));
  assert.equal(cfg.from, c.flowchart.steps[9].id);
  assert.equal(cfg.to, c.flowchart.steps[11].id, "defaults to three steps");
  const b = buildBrief(c, { code: "3333", config: cfg, origin: "page" }, "https://x.test").text;
  assert.match(b, /# SECTION: STEPS 10 TO 12/);
  assert.match(b, /steps 1 to 9 agreed/);
  assert.match(b, /already raised and dropped objection 1\b/);
  assert.match(b, new RegExp(`Example\\. Volunteer: "${c.flowchart.steps[9].question.replace(/[?]/g, "\\?")}"`), "the worked example starts at the section");
  assert.ok(validateConfig(c, withSection(c, { mode: "seam", character: "01-mia-receptive" }, 1, 13)), "whole flowchart is not a section");
  assert.ok(validateConfig(c, withSection(c, { mode: "seam", character: "01-mia-receptive" }, 12, 10)), "backwards range");
  assert.ok(validateConfig(c, { mode: "seam", character: "01-mia-receptive" }), "needs a first step");
});

test("log_rep's moves include every move AV's catalogue recommends", () => {
  const moves = new Set(repMoves(c));
  for (const m of ["victims_position", "choice_contrast", "difficulty_inversion", "trade_places", "character_frame", "defer_to_step", "inform_then_step", "other"]) assert.ok(moves.has(m), m);
});

test("invalid configs are rejected", () => {
  assert.ok(validateConfig(c, { mode: "nope" }));
  assert.ok(validateConfig(c, { mode: "coached" }));
  assert.ok(validateConfig(c, { mode: "walk-away", character: "01-mia-receptive" }));
  assert.ok(validateConfig(c, { mode: "drill", drill: "ill_try_hope_think", timing: "early" }));
});

test("our coaching text follows AV's language rules", () => {
  // Only files we write (AV's own quotes in source/ are AV's business).
  const banned = (c.flowchart.language_rules.unacceptable_terms ?? []).map((t) => normalise(t.replace(/".*"/, "")).trim()).filter((t) => t && t !== "it when referring to animals");
  const root = path.join(c.root, "content");
  const files = ["modes", "brief", "rubric"].flatMap((d) => fs.readdirSync(path.join(root, d)).map((f) => path.join(root, d, f)));
  for (const f of files) {
    const text = normalise(fs.readFileSync(f, "utf8").replace(/Never use[^\n]*/g, "").replace(/\{\{[^}]+\}\}/g, ""));
    for (const t of banned) assert.ok(!text.includes(` ${t} `), `${path.relative(root, f)} uses "${t}"`);
  }
  for (const ch of c.characters.values()) for (const t of banned) assert.ok(!normalise(ch.coach_notes).includes(t), `${ch.id} coach_notes uses "${t}"`);
  for (const d of c.drills.values()) if (!d.auto) for (const tm of Object.values(d.timings)) for (const t of banned) assert.ok(!normalise(tm!.good_move).includes(t), `${d.id} good_move uses "${t}"`);
});

test("if AV reorders steps, ids follow the questions and stale derived files are flagged", () => {
  // Simulate a new protocol that swaps steps 9 and 10 (as the Nov 2026 version did) and is dated later.
  const YAML = require("yaml");
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "avpp-reorder-"));
  try {
    fs.cpSync(path.join(c.root, "content"), path.join(tmp, "content"), { recursive: true });
    fs.cpSync(path.join(c.root, "source", "derived"), path.join(tmp, "source", "derived"), { recursive: true });
    const srcFile = path.join(c.root, "source/av-activism101/flowcharts/flowcharts.yaml");
    const doc = YAML.parse(fs.readFileSync(srcFile, "utf8"));
    const steps = doc.flowcharts[0].steps;
    [steps[8], steps[9]] = [{ ...steps[9], n: 9 }, { ...steps[8], n: 10 }];
    doc.source.last_updated = "2027-01-15";
    fs.mkdirSync(path.join(tmp, "source/av-activism101/flowcharts"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "source/av-activism101/flowcharts/flowcharts.yaml"), YAML.stringify(doc));
    const c2 = loadContent(tmp);
    assert.equal(c2.flowchart.steps.find((s) => s.id === "s10_stopping")!.n, 9);
    assert.equal(c2.flowchart.steps.find((s) => s.id === "s9_why")!.n, 10);
    assert.ok(c2.warnings.some((w) => w.startsWith("moments: step numbers follow the protocol of 2026-12-03")));
    assert.ok(c2.warnings.some((w) => w.startsWith("objections: written for the protocol of 2026-12-03")));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
