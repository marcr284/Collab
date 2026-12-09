import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

const CATEGORIES = ["coding", "writing", "reasoning", "creative", "quick"] as const;
type Cat = typeof CATEGORIES[number];

function heuristic(p: string): { category: Cat; reason: string } {
  const s = p.toLowerCase();
  if (/```|\b(code|function|bug|error|python|javascript|typescript|sql|regex|api|script|powershell|bash|compile|stack trace)\b/.test(s))
    return { category: "coding", reason: "Mentions code or programming terms." };
  if (/\b(poem|story|lyrics|slogan|brainstorm|name ideas|creative|imagine|fiction)\b/.test(s))
    return { category: "creative", reason: "Asks for creative or imaginative output." };
  if (/\b(write|draft|email|letter|rewrite|edit|proofread|summar|memo|policy|report|essay)\b/.test(s))
    return { category: "writing", reason: "Asks for drafting or editing text." };
  if (/\b(why|analy|compare|evaluate|plan|strategy|risk|pros and cons|calculate|math|prove|decide)\b/.test(s) || s.length > 600)
    return { category: "reasoning", reason: "Needs analysis or multi-step thinking." };
  return { category: "quick", reason: "Short, simple question." };
}

export async function POST(req: Request) {
  if (!(await requireUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { prompt, routerModel } = await req.json().catch(() => ({}));
  if (typeof prompt !== "string" || !prompt.trim()) return NextResponse.json({ error: "Empty prompt" }, { status: 400 });

  const key = process.env.OPENROUTER_API_KEY;
  if (key && typeof routerModel === "string" && routerModel) {
    try {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "Collab router" },
        body: JSON.stringify({
          model: routerModel,
          temperature: 0,
          max_tokens: 80,
          messages: [
            { role: "system", content: `Classify the user's request into exactly one category: ${CATEGORIES.join(", ")}. coding = programming/scripts/tech config; writing = drafting/editing business text; reasoning = analysis, planning, math, decisions; creative = stories, ideas, naming; quick = short factual or simple questions. Reply ONLY with JSON: {"category":"...","reason":"<max 12 words>"}` },
            { role: "user", content: prompt.slice(0, 4000) }
          ]
        })
      });
      if (r.ok) {
        const j = await r.json();
        const txt: string = j.choices?.[0]?.message?.content || "";
        const m = txt.match(/\{[\s\S]*\}/);
        if (m) {
          const out = JSON.parse(m[0]);
          if (CATEGORIES.includes(out.category)) return NextResponse.json({ category: out.category, reason: String(out.reason || "").slice(0, 120), method: "model" });
        }
      }
    } catch {}
  }
  return NextResponse.json({ ...heuristic(prompt), method: "rules" });
}
