"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRun, type Out } from "@/lib/useRun";
import Composer from "@/components/Composer";
import Answer from "@/components/Answer";
import Question from "@/components/Question";
import PageHead from "@/components/Page";
import { ROUTE_CATEGORIES, type Msg, type RouteCategory } from "@/lib/types";

type Turn = { prompt: string; out?: Out; category?: RouteCategory; reason?: string; routing?: boolean };

function AutoInner() {
  const r = useRun("auto-route");
  const { settings, suggest, name } = r.ctx;
  const [turns, setTurns] = useState<Turn[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const modelFor = (c: RouteCategory) => settings.routes[c] || suggest(c);

  useEffect(() => {
    if (!r.loaded) return;
    const out: Turn[] = [];
    r.loaded.forEach(m => {
      if (m.role === "user") out.push({ prompt: m.content });
      else if (m.role === "assistant" && out.length) {
        const t = out[out.length - 1];
        t.out = { model: m.model || "", text: m.content, meta: m.meta?.display }; t.category = m.meta?.category; t.reason = m.meta?.reason;
      }
    });
    setTurns(out);
  }, [r.loaded]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [turns]);

  const send = async (prompt: string) => {
    r.start();
    const idx = turns.length;
    const set = (fn: (t: Turn) => Turn) => setTurns(ts => { const n = [...ts]; n[idx] = fn(n[idx]); return n; });
    setTurns(ts => [...ts, { prompt, routing: true }]);
    let category: RouteCategory = "quick", reason = "";
    try {
      const res = await fetch("/api/route-prompt", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, routerModel: settings.routerModel || suggest("router") }) });
      const j = await res.json(); if (j.category) { category = j.category; reason = j.reason || ""; }
    } catch {}
    const model = modelFor(category);
    set(t => ({ ...t, routing: false, category, reason }));
    const cid = await r.ensureConv(prompt, [model]);
    r.saveUser(cid, prompt);
    const hist: Msg[] = [...r.system()];
    turns.forEach(t => { if (t.out?.text) hist.push({ role: "user", content: t.prompt }, { role: "assistant", content: t.out.text }); });
    hist.push({ role: "user", content: prompt });
    await r.runOne(model, hist, o => set(t => ({ ...t, out: o })), cid, "assistant", { category, reason });
    r.end();
  };

  const label = (c?: RouteCategory) => ROUTE_CATEGORIES.find(x => x.key === c)?.label || c;

  return (
    <div className="page">
      <PageHead title="Auto-route" sub="Collab reads each prompt and sends it to the model you've set for that kind of work.">
        <Link href="/settings#routes" className="btn ghost sm">Edit routes</Link>
      </PageHead>
      <div className="route-map">
        {ROUTE_CATEGORIES.map(c => (
          <div key={c.key} className="route-pill"><b>{c.label}</b><span>{name(modelFor(c.key)) || "—"}</span></div>
        ))}
      </div>
      <div className="thread">
        {!turns.length && <div className="empty">Ask anything. You'll see which model was picked and why.</div>}
        {turns.map((t, i) => (
          <div key={i}>
            <Question text={t.prompt} className="bubble-user" />
            <div className="bubble-ai">
              <div className="route-badge">
                {t.routing ? "Choosing a model…" : <>Routed to <b>{name(t.out?.model || modelFor(t.category || "quick"))}</b> · {label(t.category)}{t.reason ? ` — ${t.reason}` : ""}</>}
              </div>
              {t.out && <Answer {...t.out} question={t.prompt} />}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <Composer onSend={send} onStop={r.stop} busy={r.busy} placeholder="Ask anything — Collab picks the model…" />
    </div>
  );
}
export default function AutoRoutePage() { return <Suspense><AutoInner /></Suspense>; }
