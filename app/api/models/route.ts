import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export const revalidate = 3600;

export async function GET() {
  if (!(await requireUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const r = await fetch("https://openrouter.ai/api/v1/models", { next: { revalidate: 3600 } });
  if (!r.ok) return NextResponse.json({ error: "Could not load models" }, { status: 502 });
  const j = await r.json();
  const models = (j.data || [])
    .filter((m: any) => (m.architecture?.output_modalities || ["text"]).includes("text"))
    // Batch endpoints only accept batch jobs, so they can never answer a chat.
    .filter((m: any) => !/:batch\b/i.test(m.id) && !/\(batch\)/i.test(m.name || ""))
    .map((m: any) => ({
      id: m.id, name: m.name, context: m.context_length, created: m.created,
      prompt: parseFloat(m.pricing?.prompt) || 0, completion: parseFloat(m.pricing?.completion) || 0
    }))
    .sort((a: any, b: any) => a.name.localeCompare(b.name));
  return NextResponse.json({ models });
}
