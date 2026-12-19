export type ObjectionKind = "moral_excuse" | "practical_barrier" | "side_topic" | "hedge" | "bad_faith";

export interface Step {
  id: string; n: number; question: string; principle: string; principle_text: string;
  guidance?: string; follow_ups?: string[];
  short: string; done_when: string; levers: string[];
  objections: string[]; moments: string[];
}

export interface Flowchart {
  id: string; title: string; protocol_date: string; steps: Step[];
  rules: string[]; tips: string[]; remember: string[];
  set_lines: Record<string, string>;
  core_principles: { name: string; text: string }[];
  control_points: { name: string; points: string[]; text: string }[];
  language_rules: {
    unacceptable_terms?: string[];
    say_instead?: { bad: string; good: string[] }[];
    health_questions?: string;
    other_donts?: string[];
  };
  others: { id: string; title: string; use_when: string; steps: { n: number; question: string; guidance?: string }[] }[];
}

export interface Objection {
  id: string; label: string; family: string; kind: ObjectionKind;
  typical_lines: string[]; recommended_move: string; timing_rule: string; basis: string;
  av_guidance: string; coach_checks: string[];
  home_step?: string; home_agreed: string[]; moments: string[];
}

export interface Moment {
  id: string; video: string; title: string; start: string; start_s: number; url: string; kind: string;
  steps: string[]; objections: string[]; principles: string[];
  what_happens: string; quote: string; why_useful: string; strength: string;
}

export interface Principle {
  id: string; name: string; brief: string; description?: string; bad?: string; good?: string;
  severity?: string; source?: string; review?: string;
}

export interface Fact { id: string; topic: string; claim: string; confidence: string; source: string; note?: string; keywords?: string[] }

export interface Character {
  id: string; name: string; display: string; difficulty: number; archetype: string; scene: string;
  backstory: Record<string, string | number>;
  voice: { style: string; turn_length: string };
  resistance: { profile: string; moves_on: string; never_concedes?: string[] };
  example_reply: string;
  objections: { at: string; objection?: string; line: string; loops_back?: boolean }[];
  walk_away_signals?: string; win_condition: string; coach_notes: string;
  target_principles?: string[]; moments?: string[]; review?: string;
}

export interface DrillTiming {
  start_step: string; already_agreed: string[]; scene: string;
  example_opener: string; example_reply: string; good_move: string; mistakes?: string;
}

export interface Drill {
  id: string; title: string; objection: string; kind: ObjectionKind; family: string;
  character: { name: string; description: string };
  variations: string[]; reps: number;
  timings: { early?: DrillTiming; late?: DrillTiming };
  target_principles: string[]; moments: string[]; review?: string; auto: boolean;
}

export interface Mode {
  id: string; title: string; summary: string; needs: "character" | "drill" | "mix" | "none";
  roleplay: "character" | "reversal" | "none"; logs_reps: boolean; section: boolean; archetypes?: string[]; order: number; body: string;
}

export interface Brief {
  roleplay_state: string; roleplay_state_reversal: string; role_contract: string; debrief: string;
  opening: { character: string; reversal: string; none: string; mix: string; seam: string };
}

export interface Reel { id: string; label: string; file: string; note?: string; path: string }

export interface Content {
  root: string;
  flowchart: Flowchart;
  objections: Map<string, Objection>;
  moments: Map<string, Moment>;
  /** AV's moves (from the objection catalogue), id → what it is. */
  moves: Map<string, string>;
  principles: Principle[];
  facts: { review_status: string; facts: Fact[]; dont_say: { claim: string; why: string; instead: string; keywords?: string[] }[] };
  characters: Map<string, Character>;
  drills: Map<string, Drill>;
  modes: Map<string, Mode>;
  brief: Brief;
  reels: Reel[];
  mix: { title: string; character: { name: string; description: string }; objections: string[] };
  warnings: string[];
  loaded_at: string;
}
