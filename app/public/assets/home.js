(() => {
const $ = (id) => document.getElementById(id);
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const url = location.origin + "/mcp";
$("mcpurl").textContent = url;
$("copyurl").onclick = async () => { await navigator.clipboard.writeText(url); $("copyurl").textContent = "Copied"; };

let O = null, tab = "talk", mode = "coached", character = null, drill = null, timing = "late", mix = false, from = 10, to = 12;
const MAX_SECTION = 6;

function tabs() {
  for (const b of $("tabs").children) b.classList.toggle("on", b.dataset.t === tab);
  for (const t of ["talk", "drill", "study"]) $("t-" + t).classList.toggle("hidden", t !== tab);
  summary();
}
$("tabs").onclick = (e) => { if (e.target.dataset.t) { tab = e.target.dataset.t; tabs(); } };

function renderTalk() {
  const modes = O.modes.filter((m) => m.needs === "character");
  $("modes").innerHTML = modes.map((m) => `<button data-m="${m.id}" class="${m.id === mode ? "on" : ""}">${esc(m.title)}</button>`).join("");
  const m = O.modes.find((x) => x.id === mode);
  $("modesum").textContent = m?.summary || "";
  $("range").classList.toggle("hidden", !m?.section);
  if (m?.section) renderRange();
  const chars = O.characters.filter((c) => !m?.archetypes || m.archetypes.includes(c.archetype));
  if (character && !chars.some((c) => c.id === character)) character = null;
  $("chars").innerHTML = chars.map((c) => `<button class="card ${c.id === character ? "on" : ""}" data-c="${c.id}">
    <span class="dots">${"●".repeat(c.difficulty)}${"○".repeat(5 - c.difficulty)}</span><b>${esc(c.name)}</b><small>${esc(c.display)}</small></button>`).join("");
}
function renderRange() {
  const opt = (n, sel) => { const s = O.steps.find((x) => x.n === n); return `<option value="${n}" ${n === sel ? "selected" : ""}>${n} · ${esc(s.short)}</option>`; };
  to = Math.min(Math.max(to, from), from + MAX_SECTION - 1, O.steps.length);
  $("from").innerHTML = O.steps.map((s) => opt(s.n, from)).join("");
  $("to").innerHTML = O.steps.filter((s) => s.n >= from && s.n < from + MAX_SECTION).map((s) => opt(s.n, to)).join("");
}
$("from").onchange = () => { from = +$("from").value; to = Math.min(from + 2, O.steps.length); renderRange(); summary(); };
$("to").onchange = () => { to = +$("to").value; summary(); };
$("modes").onclick = (e) => { if (e.target.dataset.m) { mode = e.target.dataset.m; renderTalk(); summary(); } };
$("chars").onclick = (e) => { const c = e.target.closest("[data-c]"); if (c) { character = c.dataset.c; renderTalk(); summary(); } };

function renderDrills() {
  const byKind = {};
  for (const d of O.drills) (byKind[d.kind] ??= []).push(d);
  $("drills").innerHTML = Object.entries(byKind).map(([k, list]) => `<div class="kindh">${esc(O.kinds[k])}</div><div class="grid">${list.map((d) =>
    `<button class="card ${d.id === drill ? "on" : ""}" data-d="${d.id}"><b>${esc(d.title)}</b><small>“${esc(d.sample)}”${d.timings.length < 2 ? ` · ${d.timings[0]} only` : ""}</small></button>`).join("")}</div>`).join("");
}
$("drills").onclick = (e) => {
  const c = e.target.closest("[data-d]"); if (!c) return;
  drill = c.dataset.d; mix = false; $("mix").classList.remove("on");
  const d = O.drills.find((x) => x.id === drill);
  if (!d.timings.includes(timing)) timing = d.timings[0];
  renderDrills(); summary();
};
$("timing").onclick = (e) => { if (e.target.dataset.v) { timing = e.target.dataset.v; summary(); } };
$("mix").onclick = () => { mix = true; drill = null; $("mix").classList.add("on"); renderDrills(); summary(); };
$("study").onclick = () => { $("study").classList.add("on"); summary(); };

function config() {
  if (tab === "talk") return character ? (O.modes.find((m) => m.id === mode)?.section ? { mode, character, from_step: from, to_step: to } : { mode, character }) : null;
  if (tab === "drill") return mix ? { mode: "objection-mix" } : drill ? { mode: "drill", drill, timing } : null;
  return $("study").classList.contains("on") ? { mode: "free-chat" } : null;
}
function summary() {
  const cfg = config();
  const d = tab === "drill" && drill ? O.drills.find((x) => x.id === drill) : null;
  $("timing").classList.toggle("hidden", !d);
  if (d) for (const b of $("timing").children) { b.classList.toggle("on", b.dataset.v === timing); b.disabled = !d.timings.includes(b.dataset.v); }
  $("start").disabled = !cfg;
  let s = "Pick a character or an objection.";
  if (cfg?.character) { const c = O.characters.find((x) => x.id === cfg.character); s = `${O.modes.find((m) => m.id === mode).title}${cfg.from_step ? `, steps ${cfg.from_step} to ${cfg.to_step},` : ""} with ${c.name}, ${c.display.charAt(0).toLowerCase() + c.display.slice(1)}.`; }
  if (d) s = `Drill: ${d.title}, raised ${timing}.`;
  if (cfg?.mode === "free-chat") s = "Free chat with a coach.";
  if (cfg?.mode === "objection-mix") s = "Objection mix: the common objections in a random order.";
  $("sum").textContent = s;
}
$("start").onclick = async () => {
  const cfg = config(); if (!cfg) return;
  $("start").disabled = true; $("start").textContent = "Starting…";
  const r = await fetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cfg) });
  const j = await r.json();
  if (j.code) location.href = "/s/" + j.code; else { $("start").textContent = "Start practice"; $("start").disabled = false; $("sum").textContent = j.error || "Something went wrong."; }
};

fetch("/api/options").then((r) => r.json()).then((o) => { O = o; $("pdate").textContent = o.protocol_date; renderTalk(); renderDrills(); tabs(); });
})();
