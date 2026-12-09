import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const key = process.env.OPENROUTER_API_KEY || "";
  let credits: { total?: number; used?: number } | null = null;
  if (key) {
    try {
      const r = await fetch("https://openrouter.ai/api/v1/credits", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
      if (r.ok) { const j = await r.json(); credits = { total: j.data?.total_credits, used: j.data?.total_usage }; }
    } catch {}
  }
  return NextResponse.json({ keyConfigured: !!key, keyHint: key ? "…" + key.slice(-4) : null, credits, email: user.email });
}
