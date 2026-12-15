import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!(await requireUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return NextResponse.json({ error: "OpenRouter key is not set on the server. Add OPENROUTER_API_KEY in Vercel." }, { status: 500 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const { model, messages } = body || {};
  if (typeof model !== "string" || !Array.isArray(messages) || messages.length === 0 || messages.length > 200)
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const clean = messages
    .filter((m: any) => ["system", "user", "assistant"].includes(m?.role) && typeof m?.content === "string")
    .map((m: any) => ({ role: m.role, content: m.content.slice(0, 200_000) }));

  // max_tokens keeps OpenRouter from reserving credit for a model's huge default output limit, which can reject a request outright.
  const payload = JSON.stringify({ model, messages: clean, stream: true, max_tokens: 8000, usage: { include: true } });
  const call = () => fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: req.signal,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "Collab" },
    body: payload
  });
  let upstream = await call();
  // Busy or flaky providers often succeed a moment later.
  for (let i = 0; i < 2 && [429, 500, 502, 503, 504].includes(upstream.status); i++) {
    await new Promise(r => setTimeout(r, 800 * (i + 1)));
    upstream = await call();
  }

  if (!upstream.ok || !upstream.body) {
    let msg = `OpenRouter error ${upstream.status}`;
    try { const j = await upstream.json(); msg = j.error?.message || msg; } catch {}
    if (upstream.status === 402) msg += " — add credits on OpenRouter, or switch on free models.";
    return NextResponse.json({ error: msg }, { status: upstream.status || 502 });
  }
  return new Response(upstream.body, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" }
  });
}
