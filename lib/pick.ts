import { isFree, type Model, type RouteCategory } from "./types";
import { estimateCost, type Difficulty, type Tier, type PickItem } from "./pick-shared";

/*
 * Smart pick: choose the cheapest model that is adequate for the question.
 * OpenRouter publishes prices but no quality scores, so quality is approximated by price tier
 * within well-known labs, and only recent models are considered. Tune the numbers below if needed.
 */
const BUDGET_MAX = 2.5;   // blended $ per million tokens (1 part input : 3 parts output)
const MID_MAX = 6.0;
const ABS_MAX = 40;       // never auto-pick anything pricier than this
const TRUSTED = new Set(["anthropic", "openai", "google", "deepseek", "meta-llama", "mistralai", "qwen", "x-ai"]);
const LAB_NAME: Record<string, string> = { anthropic: "Anthropic", openai: "OpenAI", google: "Google", deepseek: "DeepSeek", "meta-llama": "Meta", mistralai: "Mistral", qwen: "Qwen", "x-ai": "xAI" };
const LAB_PREF: Record<RouteCategory, string[]> = {
  coding: ["anthropic", "openai", "deepseek", "qwen", "google"],
  writing: ["anthropic", "openai", "google", "mistralai"],
  reasoning: ["openai", "google", "deepseek", "anthropic", "x-ai"],
  creative: ["anthropic", "openai", "google", "mistralai"],
  quick: ["google", "openai", "deepseek", "meta-llama", "mistralai", "qwen"]
};
const CAT_LABEL: Record<RouteCategory, string> = { coding: "coding", writing: "writing", reasoning: "analysis", creative: "creative work", quick: "quick answers" };
const SKIP = /(batch|image|audio|tts|embed|moderat|search|online|preview|-exp|beta|:nitro|:floor|:thinking|:extended|guard)/i;
const TIER_NAME: Record<Tier, string> = { free: "Free", budget: "Budget", mid: "Mid-range", top: "Top-tier" };
const FALLBACK: Record<Tier, Tier[]> = { free: ["free"], budget: ["budget", "mid", "top"], mid: ["mid", "budget", "top"], top: ["top", "mid", "budget"] };
const LOWER: Partial<Record<Tier, Tier>> = { top: "mid", mid: "budget" };

type Cand = Model & { lab: string; tier: Tier; est: number };

function candidates(models: Model[], freeOnly: boolean, now: number, promptChars: number, systemChars: number, d: Difficulty): Cand[] {
  const day = 86400;
  const make = (maxAgeDays: number) => {
    const out: Cand[] = [];
    for (const m of models) {
      if (SKIP.test(m.id) || /batch/i.test(m.name) || (m.context || 0) < 32000) continue;
      // Variants such as ":batch", ":tee" or ":thinking" are separate endpoints and often can't be used for a normal chat. Only ":free" is allowed, and only in free mode.
      if (m.id.includes(":") && !(freeOnly && m.id.endsWith(":free"))) continue;
      const lab = m.id.split("/")[0];
      const free = isFree(m);
      if (m.created && now / 1000 - m.created > maxAgeDays * day) continue;
      if (freeOnly) { if (!free) continue; out.push({ ...m, lab, tier: "free", est: 0 }); continue; }
      if (free || !TRUSTED.has(lab)) continue;
      const blended = ((m.prompt + 3 * m.completion) / 4) * 1e6;
      if (!(blended > 0) || blended > ABS_MAX) continue;
      const tier: Tier = blended < BUDGET_MAX ? "budget" : blended < MID_MAX ? "mid" : "top";
      out.push({ ...m, lab, tier, est: estimateCost(m, promptChars, systemChars, d) });
    }
    return out;
  };
  let c = make(450);
  if (c.length < 6) c = make(900);
  return dropSuperseded(c);
}

/** Price is only a rough proxy for quality, so skip a model when a clearly newer one from the same lab
 *  sits in the same tier at a similar price (e.g. an older flagship next to its successor). */
function dropSuperseded(list: Cand[]): Cand[] {
  if (list.some(c => c.tier === "free")) return list;
  const blend = (c: Cand) => c.prompt + 3 * c.completion;
  return list.filter(c => !list.some(o =>
    o.id !== c.id && o.lab === c.lab && o.tier === c.tier &&
    (o.created || 0) - (c.created || 0) >= 90 * 86400 && blend(o) <= blend(c) * 1.6));
}

function build(slots: Tier[], cands: Cand[], cat: RouteCategory): (Cand | undefined)[] {
  const pref = LAB_PREF[cat];
  const rank = (c: Cand) => { const i = pref.indexOf(c.lab); return i === -1 || i > 3 ? 1 : 0; };
  const order = (a: Cand, b: Cand) => rank(a) - rank(b) || (a.tier === "free" ? (b.created || 0) - (a.created || 0) : a.est - b.est);
  const chosen: (Cand | undefined)[] = [];
  const usedLab = new Set<string>(), usedId = new Set<string>();
  for (const pass of [0, 1]) {
    slots.forEach((tier, i) => {
      if (chosen[i]) return;
      for (const t of FALLBACK[tier]) {
        const list = cands.filter(c => c.tier === t && !usedId.has(c.id) && (pass === 1 || !usedLab.has(c.lab))).sort(order);
        if (list.length) { chosen[i] = list[0]; usedId.add(list[0].id); usedLab.add(list[0].lab); return; }
      }
    });
  }
  return chosen;
}

/** A comparison always has at least this many models (four when the catalog and the cap allow). */
export const MIN_MODELS = 3;

export function selectModels(opts: {
  models: Model[]; category: RouteCategory; difficulty: Difficulty; freeOnly: boolean; cap: number;
  promptChars: number; systemChars: number; now?: number; exclude?: string[]; count?: number;
}): { picks: PickItem[]; backups: PickItem[]; estTotal: number; notes: string[] } {
  const { models, category, difficulty, freeOnly, cap, promptChars, systemChars } = opts;
  const skip = new Set(opts.exclude || []);
  const cands = candidates(models, freeOnly, opts.now ?? Date.now(), promptChars, systemChars, difficulty).filter(c => !skip.has(c.id));
  let slots: Tier[] = freeOnly
    ? ["free", "free", "free", "free"]
    : difficulty === "simple" ? ["budget", "budget", "budget", "budget"] : difficulty === "moderate" ? ["budget", "budget", "mid", "mid"] : ["top", "top", "mid", "mid"];
  if (opts.count) slots = slots.slice(0, Math.max(1, opts.count));
  const notes: string[] = [];
  let built = build(slots, cands, category);
  const total = (b: (Cand | undefined)[]) => b.reduce((s, c) => s + (c?.est || 0), 0);

  if (!freeOnly && cap > 0) {
    let trimmed = false;
    while (total(built) > cap) {
      const idx = built.map((c, i) => ({ i, e: c?.est || 0 })).sort((a, b) => b.e - a.e).find(x => LOWER[slots[x.i]])?.i;
      if (idx !== undefined) slots = slots.map((t, i) => (i === idx ? LOWER[t]! : t));
      else if (slots.length > MIN_MODELS) slots = slots.slice(0, -1);
      else break;
      trimmed = true;
      built = build(slots, cands, category);
    }
    if (trimmed) notes.push(`Trimmed to fit your $${cap.toFixed(2)} cap.`);
    if (total(built) > cap) notes.push(`Even the cheapest suitable picks are estimated above your $${cap.toFixed(2)} cap. The cap guides the choice; it isn't enforced.`);
  }

  const picks: PickItem[] = built.filter((c): c is Cand => !!c).map(c => {
    const fit = LAB_PREF[category].indexOf(c.lab);
    const strong = fit !== -1 && fit <= 3 ? ` Strong fit for ${CAT_LABEL[category]}.` : "";
    return {
      id: c.id, name: c.name, tier: c.tier, estCost: c.est,
      why: c.tier === "free" ? `Free model from ${LAB_NAME[c.lab] || c.lab}.${strong}` : `${TIER_NAME[c.tier]} from ${LAB_NAME[c.lab] || c.lab}: the cheapest ${TIER_NAME[c.tier].toLowerCase()} option.${strong}`
    };
  });
  if (!picks.length) notes.push("No suitable models were found in the catalog.");
  else if (picks.length < MIN_MODELS && !opts.count) notes.push(`Only ${picks.length} suitable model${picks.length === 1 ? " was" : "s were"} found.`);

  // Reserve models that can step in if a pick fails or comes back empty: unused labs first, then cheapest.
  const usedIds = new Set(picks.map(p => p.id)), usedLabs = new Set(built.filter(Boolean).map(c => c!.lab));
  const backups: PickItem[] = cands.filter(c => !usedIds.has(c.id))
    .sort((a, b) => Number(usedLabs.has(a.lab)) - Number(usedLabs.has(b.lab)) || (a.tier === "free" ? (b.created || 0) - (a.created || 0) : a.est - b.est))
    .slice(0, 8)
    .map(c => ({ id: c.id, name: c.name, tier: c.tier, estCost: c.est, why: `Backup from ${LAB_NAME[c.lab] || c.lab}.` }));
  return { picks, backups, estTotal: total(built), notes };
}
