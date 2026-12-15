import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { classify } from "@/lib/classify";
import { selectModels } from "@/lib/pick";
import type { PickResult } from "@/lib/pick-shared";
import type { Model } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!(await requireUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const prompt = typeof b.prompt === "string" ? b.prompt : "";
  if (!prompt.trim()) return NextResponse.json({ error: "Empty prompt" }, { status: 400 });
  const freeOnly = b.freeOnly === true;
  const cap = Math.min(Math.max(Number(b.maxCost) || 0, 0), 20);
  const systemChars = Math.min(Math.max(Number(b.systemChars) || 0, 0), 50000);
  const exclude: string[] = Array.isArray(b.exclude) ? b.exclude.filter((x: any) => typeof x === "string").slice(0, 20) : [];
  const count = Number.isFinite(Number(b.count)) && Number(b.count) > 0 ? Math.min(Number(b.count), 4) : undefined;
  const routerModel = typeof b.routerModel === "string" ? b.routerModel : undefined;

  const r = await fetch("https://openrouter.ai/api/v1/models", { next: { revalidate: 3600 } });
  if (!r.ok) return NextResponse.json({ error: "Could not load the model catalog" }, { status: 502 });
  const j = await r.json();
  const models: Model[] = (j.data || [])
    .filter((m: any) => (m.architecture?.output_modalities || ["text"]).includes("text"))
    .map((m: any) => ({ id: m.id, name: m.name, context: m.context_length, created: m.created, prompt: parseFloat(m.pricing?.prompt) || 0, completion: parseFloat(m.pricing?.completion) || 0 }));

  const c = await classify(prompt, routerModel, process.env.OPENROUTER_API_KEY);
  let sel = selectModels({ models, category: c.category, difficulty: c.difficulty, freeOnly, cap, promptChars: prompt.length, systemChars, exclude, count });
  // "Different models" must not leave the user with fewer than three; fall back to allowing repeats.
  if (exclude.length && !count && sel.picks.length < 3) {
    sel = selectModels({ models, category: c.category, difficulty: c.difficulty, freeOnly, cap, promptChars: prompt.length, systemChars });
    sel.notes.push("Not enough different models were available, so some picks repeat the earlier ones.");
  }
  const out: PickResult = { category: c.category, difficulty: c.difficulty, reason: c.reason, method: c.method, picks: sel.picks, backups: sel.backups, estTotal: sel.estTotal, cap, notes: sel.notes };
  return NextResponse.json(out);
}
