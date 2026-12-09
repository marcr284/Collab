"use client";
import { Suspense, useEffect, useState } from "react";
import { useRun, type Out } from "@/lib/useRun";
import ModelPicker from "@/components/ModelPicker";
import Composer from "@/components/Composer";
import Answer from "@/components/Answer";
import PageHead from "@/components/Page";
import type { Msg } from "@/lib/types";

type Round = { prompt: string; answers: Record<string, Out> };

function CompareInner() {
  const r = useRun("compare");
  const { settings, update, name, settingsLoaded, models } = r.ctx;
  const [rounds, setRounds] = useState<Round[]>([]);
  const picked = settings.compareModels;

  useEffect(() => {
    if (!r.loaded) return;
    const out: Round[] = [];
    r.loaded.forEach(m => {
      if (m.role === "user") out.push({ prompt: m.content, answers: {} });
      else if (m.role === "assistant" && out.length && m.model) out[out.length - 1].answers[m.model] = { model: m.model, text: m.content, meta: m.meta?.display };
    });
    setRounds(out);
    if (out.length) { const ms = Object.keys(out[out.length - 1].answers); if (ms.length) update({ compareModels: ms.slice(0, 4) }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.loaded]);

  const send = async (prompt: string) => {
    r.start();
    const idx = rounds.length;
    setRounds(rs => [...rs, { prompt, answers: {} }]);
    const cid = await r.ensureConv(prompt, picked);
    r.saveUser(cid, prompt);
    await Promise.all(picked.map(id => {
      const hist: Msg[] = [...r.system()];
      rounds.forEach(rd => { if (rd.answers[id]?.text) { hist.push({ role: "user", content: rd.prompt }, { role: "assistant", content: rd.answers[id].text }); } });
      hist.push({ role: "user", content: prompt });
      return r.runOne(id, hist, o => setRounds(rs => { const n = [...rs]; n[idx] = { ...n[idx], answers: { ...n[idx].answers, [id]: o } }; return n; }), cid);
    }));
    r.end();
  };

  return (
    <div className="page">
      <PageHead title="Compare" sub="Send one prompt to up to four models and read the answers side by side.">
        {settingsLoaded && models.length > 0 && <ModelPicker value={picked} onChange={v => update({ compareModels: v })} max={4} />}
      </PageHead>
      {!picked.length && <div className="empty">Add two to four models above to compare them.</div>}
      {picked.length > 0 && (
        <div className="columns" style={{ gridTemplateColumns: `repeat(${picked.length}, minmax(260px, 1fr))` }}>
          {picked.map(id => (
            <section key={id} className="col">
              <header className="col-head"><b>{name(id)}</b><span className="muted small">{id}</span></header>
              <div className="col-body">
                {!rounds.length && <div className="muted small">Waiting for a prompt.</div>}
                {rounds.map((rd, i) => (
                  <div key={i}>
                    <div className="mini-user">{rd.prompt}</div>
                    {rd.answers[id] ? <Answer {...rd.answers[id]} /> : <div className="muted small">Not in this round.</div>}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      <Composer onSend={send} onStop={r.stop} busy={r.busy} placeholder="Ask all selected models…" disabled={picked.length ? undefined : "Add at least one model"} />
    </div>
  );
}
export default function ComparePage() { return <Suspense><CompareInner /></Suspense>; }
