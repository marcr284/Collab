import type { Model } from "./types";

export type Difficulty = "simple" | "moderate" | "hard";
export type Tier = "free" | "budget" | "mid" | "top";

/** Assumed answer length by difficulty. Used only for cost estimates. */
export const OUT_TOKENS: Record<Difficulty, number> = { simple: 400, moderate: 900, hard: 1800 };

export function estimateCost(m: Pick<Model, "prompt" | "completion">, promptChars: number, systemChars: number, d: Difficulty) {
  const inTok = Math.ceil((promptChars + systemChars) / 4) + 30;
  return inTok * m.prompt + OUT_TOKENS[d] * m.completion;
}

export type PickItem = { id: string; name: string; tier: Tier; estCost: number; why: string };
export type PickResult = {
  category: string;
  difficulty: Difficulty;
  reason: string;
  method: "model" | "rules";
  picks: PickItem[];
  backups: PickItem[];
  estTotal: number;
  cap: number;
  notes: string[];
};
