// Print the brief for a config, e.g.  npm run brief -- coached 05-ray-farmer
//                                     npm run brief -- drill health_protein_general late
import { loadContent } from "../src/content/load.ts";
import { buildBrief, validateConfig, normaliseConfig } from "../src/brief.ts";
const [mode = "coached", a, b] = process.argv.slice(2);
const c = loadContent();
const cfg: any = { mode };
if (mode === "drill") { cfg.drill = a; cfg.timing = b; } else if (a) cfg.character = a;
const err = validateConfig(c, cfg);
if (err) { console.error(err); process.exit(1); }
const out = buildBrief(c, { code: "1234", config: normaliseConfig(c, cfg), origin: "page" }, "https://example.org");
console.log(out.text);
console.error(`\n~${out.tokens_est} tokens (${out.chars} chars)`);
