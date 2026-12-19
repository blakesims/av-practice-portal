// Practice page (/s/<code>): footage, flowchart and the session card, which polls the server.
// The AI can't update this page during the roleplay (no tool calls mid-session), so it shows
// waiting → live → debrief, plus drill reps as log_rep calls arrive.
(() => {
const code = location.pathname.split("/").pop();
const $ = (id) => document.getElementById(id);
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem("avpp:" + k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem("avpp:" + k, JSON.stringify(v)) };
const OUTCOMES = { vegan_from_now: "Vegan from now", partial: "Partial", walked_away_good: "Walked away, well timed", walked_away_late: "Walked away, but late", should_have_walked: "Should have walked away", abandoned: "Stopped early" };
const CMDS = ["pause", "back in", "back one", "from the top", "harder / easier", "what step am I on?", "end"];

let S = null, FLOW = null, lastJson = "";
const ticked = new Set(store.get("ticks:" + code, []));
const open = new Set();
$("chip").textContent = "Session " + code;

// ---------------------------------------------------------------- layout toggles (remembered)
const prefs = store.get("prefs", { layout: innerWidth > 1100 ? "cube" : "study", foot: true, flow: true });
function applyPrefs() {
  document.body.className = `L-${prefs.layout} ${prefs.foot ? "" : "nofoot"} ${prefs.flow ? "" : "noflow"} ${!S || S.status === "waiting" || S.status === "done" ? "sessfirst" : ""}`;
  for (const b of $("layout").children) b.classList.toggle("on", b.dataset.v === prefs.layout);
  $("tg-foot").classList.toggle("on", prefs.foot); $("tg-flow").classList.toggle("on", prefs.flow);
  store.set("prefs", prefs);
}
$("layout").onclick = (e) => { const v = e.target.dataset?.v; if (v) { prefs.layout = v; applyPrefs(); } };
$("tg-foot").onclick = () => { prefs.foot = !prefs.foot; if (!prefs.foot) $("vid").pause(); applyPrefs(); };
$("tg-flow").onclick = () => { prefs.flow = !prefs.flow; applyPrefs(); };
applyPrefs();

// ---------------------------------------------------------------- footage: blurred until the volunteer taps play
fetch("/api/reels").then((r) => r.json()).then((reels) => {
  if (!reels.length) { $("footage").innerHTML = `<div class="none">No footage on this server yet.</div>`; return; }
  $("reel").innerHTML = reels.map((r) => `<option value="${esc(r.url)}" title="${esc(r.note)}">${esc(r.label)}</option>`).join("");
  const saved = store.get("reel", null); if (saved && reels.some((r) => r.url === saved)) $("reel").value = saved;
  $("vid").src = $("reel").value;
});
$("play").onclick = () => { $("footage").classList.remove("blurred"); $("vid").play(); };
$("blur").onclick = () => { $("footage").classList.add("blurred"); $("vid").pause(); };
$("reel").onchange = () => { store.set("reel", $("reel").value); $("vid").src = $("reel").value; $("vid").play(); };

// ---------------------------------------------------------------- flowchart
function stepState(s) {
  const r = S?.results;
  if (r) {
    if ((r.steps_hit || []).includes(s.n)) return "hit";
    if ((r.steps_partial || []).some((p) => p.step === s.n)) return "part";
    if ((r.steps_missed || []).some((m) => m.step === s.n)) return "miss";
    return "";
  }
  if (S?.drill) { if (S.drill.agreed.includes(s.n)) return "ticked"; if (S.drill.start_step === s.n) return "current"; }
  if (S?.section) { if (s.n < S.section.from) return "ticked"; if (s.n <= S.section.to) return "current"; }
  return ticked.has(s.n) ? "ticked" : "";
}
function stepNote(s) {
  const r = S?.results; if (!r) return "";
  const m = (r.steps_missed || []).find((x) => x.step === s.n) || (r.steps_partial || []).find((x) => x.step === s.n);
  return m ? esc(m.could_have_fitted || m.note || "") : "";
}
const watch = (w, label = "Watch how it's done") => w ? `<a class="watch" href="${esc(w.url)}" target="_blank" rel="noopener">▶ ${label}: ${esc(w.title.replace(/ — \d{4}$/, ""))}, ${esc(w.start)}</a>` : "";
function renderFlow() {
  if (!FLOW) return;
  const r = S?.results;
  const hasSteps = r && ["steps_hit", "steps_partial", "steps_missed"].some((k) => (r[k] || []).length);
  const hint = hasSteps ? "coloured by your debrief" : S?.drill ? `you're at step ${S.drill.start_step}` : S?.section ? `section: steps ${S.section.from} to ${S.section.to}` : S?.status === "live" ? "tap to tick" : "";
  $("railhint").textContent = hint; $("flowhint").textContent = hint || `${FLOW.steps.length} steps`;
  $("flowtitle").textContent = "Flowchart · " + FLOW.title.replace(/^Flowchart /i, "");
  $("tickhint").textContent = r ? "Green: covered. Amber: asked but not landed. Dashed: missed, with where it could have fitted. Tap a step for details."
    : S?.status === "live" && !S?.drill ? "Tap a number to tick that step off yourself (the AI can't update this live). Tap a question for its purpose and guidance."
    : `AV's current flowchart (Outreach Protocol, ${FLOW.protocol_date}). Tap a step for its purpose and a real example.`;
  $("rail").innerHTML = FLOW.steps.map((s) => { const note = stepNote(s); return `<div class="rs ${stepState(s)}" data-n="${s.n}" title="${esc(s.principle)}"><div class="num">${s.n}</div><div>${esc(s.question)}${note ? `<div class="note">${note}</div>` : ""}</div></div>`; }).join("");
  $("steps").innerHTML = FLOW.steps.map((s) => {
    const note = stepNote(s);
    return `<li class="step ${stepState(s)} ${open.has(s.n) ? "open" : ""}" data-n="${s.n}"><div class="num">${s.n}</div><div>
      <div class="q">${esc(s.question)}</div><div class="p">${esc(s.principle)}</div>
      ${note ? `<div class="note">${note}</div>` : ""}
      <div class="g"><p>${esc(s.principle_text)}</p>${s.guidance ? `<p><b>What to say:</b> ${esc(s.guidance)}</p>` : ""}
        ${(s.follow_ups || []).length ? `<p><b>Follow-ups:</b> ${s.follow_ups.map((f) => `“${esc(f)}”`).join(" · ")}</p>` : ""}
        ${s.done_when ? `<p class="mut"><b>Done when:</b> ${esc(s.done_when)}</p>` : ""}
        ${(s.moments || []).filter(Boolean).map((m) => watch(m, "See it in a real conversation")).join("")}</div>
    </div></li>`;
  }).join("");
}
function onStep(e) {
  const el = e.target.closest("[data-n]"); if (!el || e.target.closest("a")) return;
  const n = +el.dataset.n;
  const canTick = S?.status === "live" && !S.results && !S.drill;
  const rail = el.classList.contains("rs");
  // Live: tapping the number (or a rail row) ticks the step. Tapping the text opens the guidance.
  if (canTick && (rail || e.target.closest(".num"))) {
    ticked.has(n) ? ticked.delete(n) : ticked.add(n);
    store.set("ticks:" + code, [...ticked]);
  } else if (!rail) open.has(n) ? open.delete(n) : open.add(n);
  renderFlow();
}
$("steps").onclick = onStep; $("rail").onclick = onStep;

// ---------------------------------------------------------------- session card
const cmds = () => `<div class="cmds">${CMDS.map((c) => `<span class="cmd"><b>›</b> ${c}</span>`).join("")}</div>`;
const spoken = (c) => c.split("").join(" ");
const mins = (a, b) => Math.max(0, Math.round((new Date(b || Date.now()) - new Date(a)) / 60000));

function waitingHTML() {
  return `<div class="pad stack">
    <div class="big">Ready when <span>you</span> are.</div>
    <div class="say"><span class="label">Say to your AI (Claude or ChatGPT, voice or text)</span>“Start AVPP session ${spoken(code)}”<span class="digits">${code}</span></div>
    <div class="mut small">${esc(S.label)}</div>
    <div class="callout">This page changes to <b>Live</b> as soon as your AI starts the session. Voice too slow to pick it up? Type the line instead, then switch to voice.
      No AVPP connector yet? <a href="/#setup">Set it up (2 minutes)</a>, or <a href="#" id="copybrief">copy the brief</a> into any AI chat.</div>
    <div><span class="label">Voice commands</span>${cmds()}</div>
    <div class="mut small">Tip: when your AI asks permission to use AVPP, choose <b>Always allow</b>, so it doesn't interrupt the practice to ask again.</div>
  </div>`;
}
function liveHTML() {
  const el = S.started_at ? mins(S.started_at) : 0;
  if (S.drill) return drillHTML();
  if (S.mix) return mixHTML();
  if (S.section) return sectionHTML();
  return `<h3>Session <span class="r timer" id="timer">${el} min</span></h3><div class="pad stack">
    ${S.timed_out ? timedOutHTML() : ""}
    <div><span class="label">The scene</span><div class="scene">${esc(S.character?.scene || "Free chat: ask your AI about the flowchart, an objection or a fact.")}</div>
    <div class="meta"><span class="pill red">${esc(S.mode?.title)}</span>${S.character ? `<span class="pill">${esc(S.character.name)} · ${esc(S.character.display)}</span><span class="pill">Difficulty ${S.character.difficulty} / 5</span>` : ""}</div></div>
    ${cmds()}
    <div class="mut small">${S.mode?.roleplay === "reversal" ? "Roles reversed: you play the person; your AI shows how an outreacher would handle you." : "The character sheet stays hidden until the debrief, so the objections are a surprise."} Say <b>end</b> for your debrief.</div>
  </div>`;
}
function timedOutHTML() {
  return `<div class="callout"><b>No debrief has arrived.</b> If you've finished, say “end session” to your AI so it saves your results here. If the chat is gone, you can <a href="/">start a new session</a>.</div>`;
}
function drillHTML() {
  const d = S.drill, reps = S.reps || [];
  const boxes = Array.from({ length: Math.max(d.reps, reps.length) }, (_, i) => {
    const r = reps[i]; return `<span class="rep ${r ? esc(r.verdict) : i === reps.length && S.status === "live" ? "now" : ""}" title="${r ? esc(r.move.replaceAll("_", " ")) : ""}">${i + 1}</span>`;
  }).join("");
  const step = (n) => FLOW?.steps.find((s) => s.n === n);
  return `<h3>Objection drill <span class="r">raised ${esc(d.timing)}</span></h3><div class="pad stack">
    ${S.timed_out ? timedOutHTML() : ""}
    <div class="obj"><span class="label">${esc(d.kind)}</span>${esc(d.title)}</div>
    <div class="scene" style="font-size:15px">${esc(d.scene)}</div>
    <div><span class="label">Already agreed · each rep starts at step ${d.start_step}</span>
      <div class="agreed chips">${d.agreed.length ? d.agreed.map((n) => `<span title="${esc(step(n)?.question || "")}">✓ ${n} · ${esc(step(n)?.short || "")}</span>`).join("") : "<div class='mut'>Nothing yet: this is early in the conversation.</div>"}</div></div>
    <div><span class="label">Reps</span><div class="reps">${boxes}<span class="mut small" style="margin-left:6px">${reps.length} of ${d.reps}</span></div></div>
    ${reps.length ? `<div class="replog">${reps.map((r) => `<div><b>Rep ${r.rep} · ${esc(r.verdict)}</b> · ${esc(r.move.replaceAll("_", " "))}${r.note ? `<br>${esc(r.note)}` : ""}</div>`).join("")}</div>` : `<div class="mut small">Reps appear here as your AI logs them.</div>`}
    ${S.status === "done" ? "" : cmds()}
  </div>`;
}
function mixHTML() {
  const m = S.mix, reps = S.reps || [];
  const done = S.status === "done";
  const boxes = reps.map((r) => `<span class="rep ${esc(r.verdict)}" title="${esc(r.label || "")}">${r.rep}</span>`).join("") + (done ? "" : `<span class="rep now">${reps.length + 1}</span>`);
  const doneN = new Set(reps.map((r) => r.objection).filter(Boolean)).size;
  return `<h3>Objection mix <span class="r">${doneN} of ${m.count} done</span></h3><div class="pad stack">
    ${S.timed_out ? timedOutHTML() : ""}
    ${done ? "" : `<div class="scene" style="font-size:15px">${esc(m.character)} has an answer for everything. Your AI sets the moment before each objection (which step you're at), then ${esc(m.character)} says it. Say <b>redo</b> to try it again, or “redo the protein one” for an earlier one.</div>`}
    <div><span class="label">Reps</span><div class="reps">${boxes}<span class="mut small" style="margin-left:6px">${reps.length} logged</span></div></div>
    ${reps.length ? `<div class="replog">${reps.map((r) => `<div><b>${esc(r.label || "Objection")}${r.redo ? ` · redo${r.prev && r.prev !== r.verdict ? ` (${esc(r.prev)} → ${esc(r.verdict)})` : ""}` : ""} · ${esc(r.verdict)}</b> · ${esc(r.move.replaceAll("_", " "))}${r.note ? `<br>${esc(r.note)}` : ""}</div>`).join("")}</div>` : `<div class="mut small">Reps appear here as your AI logs them.</div>`}
    ${done && m.order ? `<details><summary class="mut small">This session's objections, in order</summary><ol class="small">${m.order.map((o) => `<li>${esc(o.label)} <span class="mut">(${esc(o.kind.toLowerCase())})</span>${o.watch ? ` · <a href="${esc(o.watch.url)}" target="_blank" rel="noopener">watch</a>` : ""}</li>`).join("")}</ol></details>` : ""}
    ${done ? "" : `<div class="cmds">${["redo", "redo the … one", "skip", "pause", "end"].map((c) => `<span class="cmd"><b>›</b> ${c}</span>`).join("")}</div>`}
  </div>`;
}
function sectionHTML() {
  const sec = S.section, reps = S.reps || [], done = S.status === "done";
  const boxes = reps.map((r) => `<span class="rep ${esc(r.verdict)}" title="${esc(r.section ? "steps " + r.section : "")}">${r.rep}</span>`).join("") + (done ? "" : `<span class="rep now">${reps.length + 1}</span>`);
  return `<h3>Practise a section <span class="r">steps ${sec.from} to ${sec.to}</span></h3><div class="pad stack">
    ${S.timed_out ? timedOutHTML() : ""}
    ${done ? "" : `<div class="scene" style="font-size:15px">${esc(S.character?.name)} has already agreed with steps 1 to ${sec.from - 1}${sec.from > 1 ? "" : " (none: you start at the beginning)"}. Start each rep with step ${sec.from}: “${esc(FLOW?.steps.find((s) => s.n === sec.from)?.question || "")}” and run to step ${sec.to}. You get one note after each run, then go again.</div>
    <div class="meta"><span class="pill red">${esc(S.mode?.title)}</span><span class="pill">${esc(S.character?.name)} · ${esc(S.character?.display)}</span></div>`}
    <div><span class="label">Runs</span><div class="reps">${boxes}<span class="mut small" style="margin-left:6px">${reps.length} logged</span></div></div>
    ${reps.length ? `<div class="replog">${reps.map((r) => `<div><b>Rep ${r.rep}${r.section ? ` · steps ${esc(r.section)}` : ""} · ${esc(r.verdict)}</b> · ${esc(r.move.replaceAll("_", " "))}${r.note ? `<br>${esc(r.note)}` : ""}</div>`).join("")}</div>` : `<div class="mut small">Each run appears here with its note.</div>`}
    ${done ? "" : `<div class="cmds">${["again", "back one", "next section", "steps 8 to 10", "harder", "end"].map((c) => `<span class="cmd"><b>›</b> ${c}</span>`).join("")}</div>`}
  </div>`;
}
/** A one-click way into a section, with the same character, starting near the weakest step. */
function sectionPickerHTML() {
  if (!S.character || !FLOW || S.mode?.roleplay !== "character") return "";
  const r = S.results || {}, last = FLOW.steps.length;
  // Suggest the three steps ending at the first missed or half-done step (else the first redo, else the close).
  const steps = (xs) => (xs || []).map((x) => x.step).filter(Boolean);
  const weak = [...steps(r.steps_missed), ...steps(r.steps_partial)];
  const w = weak.length ? Math.min(...weak) : steps(r.redos).length ? Math.min(...steps(r.redos)) : last - 1;
  const from = S.section ? S.section.from : Math.max(1, w - 2);
  const to = S.section ? S.section.to : Math.min(from + 2, last);
  const opt = (n, sel) => `<option value="${n}" ${n === sel ? "selected" : ""}>${n} · ${esc(FLOW.steps[n - 1].short)}</option>`;
  return `<div><span class="label">Practise a section with ${esc(S.character.name)}</span>
    <div class="mut small">Start partway through, already warmed up, and loop just those steps.</div>
    <div class="range">from <select id="secfrom">${FLOW.steps.map((s) => opt(s.n, from)).join("")}</select> to <select id="secto">${FLOW.steps.filter((s) => s.n >= from && s.n < from + 6).map((s) => opt(s.n, to)).join("")}</select>
    <button class="btn" id="secgo">Start</button></div></div>`;
}
function debriefHTML() {
  const r = S.results, total = FLOW?.steps.length || 13;
  const fl = r.flags || [];
  const parts = [];
  parts.push(`<div><span class="label">Outcome</span><div class="outcome">${esc(OUTCOMES[r.outcome] || r.outcome)}</div></div>`);
  if (S.mode?.roleplay !== "none" && S.config.mode !== "drill" && !S.mix) parts.push(`<div class="kpis"><div class="kpi"><b>${(r.steps_hit || []).length}/${S.section ? S.section.to - S.section.from + 1 : total}</b><span>${S.section ? "section steps" : "steps"} covered</span></div>
    <div class="kpi"><b>${r.avg_volunteer_turn_words ?? r.turn_count ?? "–"}</b><span>${r.avg_volunteer_turn_words != null ? "avg words per turn" : "turns"}</span></div>
    <div class="kpi"><b>${fl.length}</b><span>coaching flags</span></div></div>`);
  if (r.summary) parts.push(`<div>${esc(r.summary)}</div>`);
  if (r.best_moment) parts.push(`<div class="flag"><span class="id ok">BEST</span>${esc(r.best_moment)}</div>`);
  if (r.one_change) parts.push(`<div class="flag"><span class="id warn">CHANGE</span>${esc(r.one_change)}</div>`);
  if (S.drill) parts.push(drillHTML());
  if (S.mix) parts.push(mixHTML());
  if (S.section) parts.push(sectionHTML());
  for (const f of fl) parts.push(`<div class="flag"><span class="id">${esc(f.principle)}</span>${f.name ? `<b>${esc(f.name)}.</b> ` : ""}${f.example ? `<q>${esc(f.example)}</q>` : ""}${watch(f.watch)}</div>`);
  for (const o of r.objections || []) parts.push(`<div class="flag"><span class="id ${o.verdict === "good" ? "ok" : o.verdict === "ok" ? "warn" : ""}">OBJECTION</span><b>${esc(o.label)}</b>${o.move ? ` · ${esc(o.move.replaceAll("_", " "))}` : ""}${o.verdict ? ` · ${esc(o.verdict)}` : ""}${watch(o.watch)}</div>`);
  for (const x of r.redos || []) parts.push(`<div class="flag"><span class="id warn">REDO</span>${x.step ? `<b>Step ${x.step}</b>${x.principle ? ` (${esc(x.principle)})` : ""}. ` : ""}${esc(x.note || "")}</div>`);
  for (const f of r.fact_errors || []) parts.push(`<div class="flag"><span class="id">FACT</span><q>${esc(f.claim)}</q> → ${esc(f.correction)}</div>`);
  for (const m of r.risk_moments || []) parts.push(`<div class="flag"><span class="id warn">WALK AWAY?</span>${esc(m.note)}</div>`);
  const missed = [...(r.steps_missed || []), ...(r.steps_partial || [])].filter((m) => m.watch);
  if (missed.length) parts.push(`<div><span class="label">Watch how it's done</span>${missed.slice(0, 4).map((m) => watch(m.watch, `Step ${m.step}`)).join("")}</div>`);
  if (r.recommended_next) parts.push(`<div class="next"><span class="label">Recommended next</span>${esc(r.recommended_next)}</div>`);
  if (S.character?.objections) parts.push(`<details><summary class="mut small">${esc(S.character.name)}'s character sheet (objections in order)</summary><ol class="small">${S.character.objections.map((o) => `<li>${esc(o.line)}</li>`).join("")}</ol></details>`);
  parts.push(sectionPickerHTML());
  parts.push(`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="again">Practise again</button><a class="btn ghost" href="/">Choose something else</a></div>`);
  parts.push(`<div class="mut small">This feedback is your AI's own assessment, not a verdict from AV. Results are saved without any transcript.</div>`);
  return `<h3>Debrief <span class="r">${S.ended_at ? mins(S.started_at || S.created_at, S.ended_at) + " min session" : ""}</span></h3><div class="pad stack">${parts.join("")}</div>`;
}

function render() {
  const st = S.status === "done" ? ["done", "Debrief ready"] : S.status === "live" ? (S.timed_out ? ["warn", "No debrief yet"] : ["live", S.drill || S.mix || S.section ? "Drill · in your AI" : "Live · in your AI"]) : S.status === "expired" ? ["", "Expired"] : ["", "Waiting for your AI"];
  $("status").className = "status " + st[0]; $("stxt").textContent = st[1];
  applyPrefs();
  document.title = `AVPP · ${st[1]} · ${code}`;
  $("sess").innerHTML = S.status === "done" ? debriefHTML() : S.status === "live" ? liveHTML() : S.status === "expired" ? `<div class="pad">This session expired without a debrief. <a href="/">Start a new one</a>.</div>` : waitingHTML();
  const cb = $("copybrief"); if (cb) cb.onclick = async (e) => { e.preventDefault(); const t = await (await fetch(`/api/brief/${code}`)).text(); await navigator.clipboard.writeText(t); cb.textContent = "copied: paste it into a new AI chat"; };
  const sf = $("secfrom");
  if (sf) {
    sf.onchange = () => { const f = +sf.value, last = FLOW.steps.length; $("secto").innerHTML = FLOW.steps.filter((s) => s.n >= f && s.n < f + 6).map((s) => `<option value="${s.n}" ${s.n === Math.min(f + 2, last) ? "selected" : ""}>${s.n} · ${esc(s.short)}</option>`).join(""); };
    $("secgo").onclick = async () => {
      $("secgo").disabled = true;
      const r = await fetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "seam", character: S.character.id, from_step: +sf.value, to_step: +$("secto").value }) });
      const j = await r.json(); if (j.code) location.href = "/s/" + j.code; else $("secgo").textContent = j.error || "Couldn't start";
    };
  }
  const ag = $("again"); if (ag) ag.onclick = async () => { ag.disabled = true; const r = await fetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(S.config) }); const j = await r.json(); if (j.code) location.href = "/s/" + j.code; else { ag.textContent = j.error || "Couldn't start"; } };
  renderFlow();
}

async function poll() {
  try {
    const r = await fetch("/api/sessions/" + code);
    if (r.ok) { const txt = await r.text(); if (txt !== lastJson) { lastJson = txt; S = JSON.parse(txt); render(); } }
    else if (!S) { $("stxt").textContent = "No such session"; $("sess").innerHTML = `<div class="pad">There's no session with code <b>${esc(code)}</b> (codes last 24 hours). <a href="/">Start a new one</a>.</div>`; return; }
  } catch { /* offline: try again */ }
  setTimeout(poll, !S || S.status === "waiting" || S.status === "live" ? 2000 : 30000);
}
setInterval(() => { const t = $("timer"); if (t && S?.started_at) t.textContent = mins(S.started_at) + " min"; }, 15000);
document.addEventListener("visibilitychange", () => fetch(`/api/sessions/${code}/event`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "page_" + document.visibilityState }) }).catch(() => {}));
fetch("/api/flowchart").then((r) => r.json()).then((f) => { FLOW = f; renderFlow(); poll(); });
})();
