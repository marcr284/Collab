import type { RouteCategory } from "./types";
import type { Difficulty } from "./pick-shared";

export const CATS: RouteCategory[] = ["coding", "writing", "reasoning", "creative", "quick"];
const DIFFS: Difficulty[] = ["simple", "moderate", "hard"];

export function heuristicClassify(p: string): { category: RouteCategory; difficulty: Difficulty; reason: string } {
  const s = p.toLowerCase();
  let category: RouteCategory = "quick", reason = "Short, simple question.";
  if (/```|\b(code|function|bug|error|python|javascript|typescript|sql|regex|api|script|powershell|bash|compile|stack trace)\b/.test(s)) { category = "coding"; reason = "Mentions code or programming terms."; }
  else if (/\b(poem|story|lyrics|slogan|brainstorm|name ideas|creative|imagine|fiction)\b/.test(s)) { category = "creative"; reason = "Asks for creative output."; }
  else if (/\b(write|draft|email|letter|rewrite|edit|proofread|summar|memo|policy|report|essay)\b/.test(s)) { category = "writing"; reason = "Asks for drafting or editing text."; }
  else if (/\b(why|analy|compare|evaluate|plan|strategy|risk|pros and cons|calculate|math|prove|decide)\b/.test(s) || s.length > 600) { category = "reasoning"; reason = "Needs analysis or multi-step thinking."; }

  let difficulty: Difficulty = "simple";
  if (p.length > 1500 || /(architecture|strategy|trade-?offs?|step by step|root cause|audit|risk assessment|migrat|design a|prove|derive|optimi[sz]e|multi-?step)/.test(s)) difficulty = "hard";
  else if (p.length > 350 || /```|\b(explain|analy[sz]e|plan|summar|write|draft|debug|why|compare)\b/.test(s)) difficulty = "moderate";
  return { category, difficulty, reason };
}

export async function classify(prompt: string, routerModel: string | undefined, key: string | undefined) {
  const base = heuristicClassify(prompt);
  if (key && routerModel) {
    try {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "Collab smart pick" },
        body: JSON.stringify({
          model: routerModel, temperature: 0, max_tokens: 120,
          messages: [
            { role: "system", content: `Classify the user's request. category is one of: ${CATS.join(", ")} (coding = programming/scripts/tech config; writing = drafting/editing business text; reasoning = analysis, planning, math, decisions; creative = stories, ideas, naming; quick = short factual or simple questions). difficulty is one of: simple (short factual, lookup or light rewrite), moderate (needs some reasoning, drafting or debugging), hard (multi-step reasoning, complex code, high-stakes analysis or planning). Reply ONLY with JSON: {"category":"...","difficulty":"...","reason":"<max 14 words>"}` },
            { role: "user", content: prompt.slice(0, 4000) }
          ]
        })
      });
      if (r.ok) {
        const j = await r.json();
        const m = String(j.choices?.[0]?.message?.content || "").match(/\{[\s\S]*\}/);
        if (m) {
          const o = JSON.parse(m[0]);
          if (CATS.includes(o.category) && DIFFS.includes(o.difficulty))
            return { category: o.category as RouteCategory, difficulty: o.difficulty as Difficulty, reason: String(o.reason || "").slice(0, 140), method: "model" as const };
        }
      }
    } catch {}
  }
  return { ...base, method: "rules" as const };
}
