// Export volunteer feedback (private; there is no web endpoint to read it).
//   npm run feedback:export                 untriaged, as JSON
//   npm run feedback:export -- --all --csv  everything, as CSV
//   npm run feedback:export -- --triage 3,4 mark items 3 and 4 as triaged
import path from "node:path";
import { openDb } from "../src/db.ts";
import { repoRoot } from "../src/content/load.ts";

const args = process.argv.slice(2);
const db = openDb(process.env.AVPP_DB || path.join(repoRoot(), "app", "data", "avpp.sqlite"));
const ti = args.indexOf("--triage");
if (ti >= 0) {
  const ids = (args[ti + 1] || "").split(",").map(Number).filter(Boolean);
  for (const id of ids) db.prepare("UPDATE feedback SET triaged = 1 WHERE id = ?").run(id);
  console.log(`marked ${ids.length} item(s) as triaged`);
  process.exit(0);
}
const rows = db.prepare(`SELECT id, t, category, text, contact, session_code, page, triaged FROM feedback ${args.includes("--all") ? "" : "WHERE triaged = 0"} ORDER BY id`).all() as Record<string, unknown>[];
if (args.includes("--csv")) {
  const cols = ["id", "t", "category", "text", "contact", "session_code", "page", "triaged"];
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  console.log(cols.join(","));
  for (const r of rows) console.log(cols.map((c) => q(r[c])).join(","));
} else console.log(JSON.stringify(rows, null, 2));
