// Sessions: 4-digit codes that link one practice page to one chat (PRD §7.1 1a).
// A code is active while waiting or live; it's freed when the session ends or after 24 hours.
import type { DB } from "./db.ts";
import type { SessionConfig } from "./brief.ts";
import type { Content } from "./content/types.ts";

export const CODE_TTL_HOURS = 24;

export interface Session {
  id: number; code: string; config: SessionConfig; origin: "page" | "chat";
  status: "waiting" | "live" | "done" | "expired";
  practice_code: string | null;
  created_at: string; started_at: string | null; ended_at: string | null;
  brief_tokens: number | null; client: string | null; results: Results | null;
}

export interface Results {
  outcome: string;
  steps_hit?: number[];
  steps_partial?: { step: number; note?: string }[];
  steps_missed?: { step: number; could_have_fitted?: string }[];
  flags?: { principle: string; example?: string }[];
  objections?: { id: string; move?: string; verdict?: string }[];
  redos?: { step?: number; principle?: string; note?: string }[];
  fact_errors?: { claim: string; correction: string }[];
  risk_moments?: { note: string; turn?: number }[];
  best_moment?: string; one_change?: string;
  summary?: string; recommended_next?: string;
  turn_count?: number; avg_volunteer_turn_words?: number;
}

export interface Rep { rep: number; objection: string | null; section?: string | null; move: string; verdict: string; note: string | null; created_at: string }

const now = () => new Date().toISOString();

// Spoken number words → digits ("one nine six six" → 1966). Pilot lesson P2.
const WORDS: Record<string, number> = { zero: 0, oh: 0, o: 0, nought: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, fore: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9 };
export function normCode(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw).toLowerCase();
  const digits = s.replace(/[a-z]+/g, (w) => (w in WORDS ? String(WORDS[w]) : " ")).replace(/\D/g, "");
  return digits.length ? digits : null;
}

function row(r: any): Session | null {
  if (!r) return null;
  return { ...r, config: JSON.parse(r.config), results: r.results ? JSON.parse(r.results) : null };
}

export class Sessions {
  db: DB;
  constructor(db: DB) { this.db = db; }

  /** Frees codes of sessions that never finished within the TTL. */
  expireOld() {
    const cutoff = new Date(Date.now() - CODE_TTL_HOURS * 3600e3).toISOString();
    this.db.prepare("UPDATE sessions SET status = 'expired' WHERE status IN ('waiting','live') AND created_at < ?").run(cutoff);
  }

  create(config: SessionConfig, origin: "page" | "chat"): Session {
    this.expireOld();
    for (let i = 0; i < 200; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      try {
        const r = this.db.prepare("INSERT INTO sessions(code, config, origin, status, created_at) VALUES(?, ?, ?, 'waiting', ?)")
          .run(code, JSON.stringify(config), origin, now());
        return this.byId(Number(r.lastInsertRowid))!;
      } catch (e) {
        if (!String(e).includes("UNIQUE")) throw e;
      }
    }
    throw new Error("No free session codes right now");
  }

  byId(id: number): Session | null {
    return row(this.db.prepare("SELECT * FROM sessions WHERE id = ?").get(id));
  }

  /** The session a code currently points to: the active one, else the most recent within the TTL. */
  byCode(code: string): Session | null {
    const cutoff = new Date(Date.now() - CODE_TTL_HOURS * 3600e3).toISOString();
    return row(this.db.prepare(
      "SELECT * FROM sessions WHERE code = ? AND created_at >= ? ORDER BY (status IN ('waiting','live')) DESC, created_at DESC LIMIT 1",
    ).get(code, cutoff));
  }

  start(s: Session, briefTokens: number, client: string) {
    // Starting again (e.g. the volunteer said the code twice) keeps the first start time.
    this.db.prepare("UPDATE sessions SET status = CASE WHEN status = 'done' THEN status ELSE 'live' END, started_at = COALESCE(started_at, ?), brief_tokens = ?, client = ? WHERE id = ?")
      .run(now(), briefTokens, client.slice(0, 200), s.id);
  }

  addRep(s: Session, rep: Omit<Rep, "created_at">) {
    this.db.prepare("INSERT INTO reps(session_id, rep, objection, section, move, verdict, note, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)")
      .run(s.id, rep.rep, rep.objection, rep.section ?? null, rep.move, rep.verdict, rep.note, now());
  }

  reps(s: Session): Rep[] {
    return this.db.prepare("SELECT rep, objection, section, move, verdict, note, created_at FROM reps WHERE session_id = ? ORDER BY id").all(s.id) as unknown as Rep[];
  }

  end(s: Session, results: Results, c: Content) {
    const db = this.db;
    db.exec("BEGIN");
    try {
      db.prepare("UPDATE sessions SET status = 'done', ended_at = ?, results = ? WHERE id = ?").run(now(), JSON.stringify(results), s.id);
      for (const t of ["session_steps", "session_principles", "session_objections"]) db.prepare(`DELETE FROM ${t} WHERE session_id = ?`).run(s.id);
      const step = (n: number) => c.flowchart.steps.find((x) => x.n === n);
      const ins = db.prepare("INSERT INTO session_steps(session_id, step_id, step_n, status, note) VALUES(?, ?, ?, ?, ?)");
      for (const n of results.steps_hit ?? []) { const st = step(n); if (st) ins.run(s.id, st.id, n, "hit", null); }
      for (const p of results.steps_partial ?? []) { const st = step(p.step); if (st) ins.run(s.id, st.id, p.step, "partial", p.note ?? null); }
      for (const m of results.steps_missed ?? []) { const st = step(m.step); if (st) ins.run(s.id, st.id, m.step, "missed", m.could_have_fitted ?? null); }
      const pr = db.prepare("INSERT INTO session_principles(session_id, principle, example) VALUES(?, ?, ?)");
      for (const f of results.flags ?? []) pr.run(s.id, f.principle, f.example ?? null);
      const ob = db.prepare("INSERT INTO session_objections(session_id, objection, move, verdict) VALUES(?, ?, ?, ?)");
      for (const o of results.objections ?? []) ob.run(s.id, o.id, o.move ?? null, o.verdict ?? null);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }

  recent(limit = 50): Session[] {
    return (this.db.prepare("SELECT * FROM sessions ORDER BY id DESC LIMIT ?").all(limit) as any[]).map((r) => row(r)!);
  }
}

/** Events: every tool call and page signal, with timings. What made the pilot debuggable. */
export class Events {
  db: DB;
  constructor(db: DB) { this.db = db; }
  log(type: string, data: Record<string, unknown> = {}, sessionId?: number | null) {
    const t = now();
    this.db.prepare("INSERT INTO events(t, type, session_id, data) VALUES(?, ?, ?, ?)").run(t, type, sessionId ?? null, JSON.stringify(data));
    return t;
  }
  recent(limit = 300) {
    return (this.db.prepare(
      "SELECT e.t, e.type, s.code, e.data FROM events e LEFT JOIN sessions s ON s.id = e.session_id ORDER BY e.id DESC LIMIT ?",
    ).all(limit) as any[]).map((e) => ({ t: e.t, type: e.type, code: e.code, ...JSON.parse(e.data || "{}") }));
  }
  forSession(id: number) {
    return (this.db.prepare("SELECT t, type, data FROM events WHERE session_id = ? ORDER BY id").all(id) as any[])
      .map((e) => ({ t: e.t, type: e.type, ...JSON.parse(e.data || "{}") }));
  }
}
