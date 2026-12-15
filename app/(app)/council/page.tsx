"use client";
import { Suspense, useEffect, useState } from "react";
import { useRun, type Out } from "@/lib/useRun";
import ModelPicker from "@/components/ModelPicker";
import Composer from "@/components/Composer";
import Answer from "@/components/Answer";
import Question from "@/components/Question";
import PageHead from "@/components/Page";
import type { Msg } from "@/lib/types";

type Session = { prompt: string; answers: Record<string, Out>; verdict?: Out; stage: "members" | "judging" | "done" };

const JUDGE_SYSTEM = `You chair an expert council. Several AI models answered the same question independently.
1. Under "Agreement", list what they agree on.
2. Under "Disagreements & errors", name each real disagreement or mistake and say which answer is right and why.
3. Under "Final answer", write the single best answer, combining the strongest points. Be direct.`;

function CouncilInner() {
  const r = useRun("council");
  const { settings, update, name, suggest, settingsLoaded, models } = r.ctx;
  const [sessions, setSessions] = useState<Session[]>([]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const members = settings.councilMembers;
  const judge = settings.councilJudge || suggest("judge");

  useEffect(() => {
    if (!r.loaded) return;
    const out: Session[] = [];
    r.loaded.forEach(m => {
      if (m.role === "user") out.push({ prompt: m.content, answers: {}, stage: "done" });
      else if (out.length && m.role === "assistant" && m.model) out[out.length - 1].answers[m.model] = { model: m.model, text: m.content, meta: m.meta?.display };
      else if (out.length && m.role === "verdict") out[out.length - 1].verdict = { model: m.model || "", text: m.content, meta: m.meta?.display };
    });
    setSessions(out);
  }, [r.loaded]);

  const send = async (prompt: string) => {
    r.start();
    const idx = sessions.length;
    const set = (fn: (s: Session) => Session) => setSessions(ss => { const n = [...ss]; n[idx] = fn(n[idx]); return n; });
    setSessions(ss => [...ss, { prompt, answers: {}, stage: "members" }]);
    const cid = await r.ensureConv(prompt, [...members, judge]);
    r.saveUser(cid, prompt);
    const results = await Promise.all(members.map(id =>
      r.runOne(id, [...r.system(), { role: "user", content: prompt }], o => set(s => ({ ...s, answers: { ...s.answers, [id]: o } })), cid)));
    const good = results.filter(o => o.text);
    if (!good.length) { set(s => ({ ...s, stage: "done" })); r.end(); return; }
    set(s => ({ ...s, stage: "judging" }));
    const body = good.map((o, i) => `### Answer ${i + 1} (${name(o.model)})\n${o.text}`).join("\n\n");
    const msgs: Msg[] = [{ role: "system", content: JUDGE_SYSTEM }, { role: "user", content: `Question:\n${prompt}\n\n${body}` }];
    await r.runOne(judge, msgs, o => set(s => ({ ...s, verdict: o })), cid, "verdict");
    set(s => ({ ...s, stage: "done" }));
    r.end();
  };

  return (
    <div className="page">
      <PageHead title="Council" sub="Members answer on their own, then a judge compares them and writes the final answer." />
      {settingsLoaded && models.length > 0 && (
        <div className="setup-row">
          <ModelPicker label="Members" value={members} onChange={v => update({ councilMembers: v })} max={4} />
          <ModelPicker label="Judge" single value={judge ? [judge] : []} onChange={v => update({ councilJudge: v[0] })} />
        </div>
      )}
      <div className="thread">
        {!sessions.length && <div className="empty">Pick two to four members and a judge, then ask a question worth a second opinion.</div>}
        {sessions.map((s, i) => (
          <div key={i} className="council-session">
            <Question text={s.prompt} className="bubble-user" />
            <div className="member-grid">
              {Object.values(s.answers).map(a => {
                const k = `${i}-${a.model}`;
                return (
                  <div key={k} className={`member${open[k] ? " expanded" : ""}`}>
                    <button className="member-head" onClick={() => setOpen(o => ({ ...o, [k]: !o[k] }))}>
                      <b>{name(a.model)}</b>
                      <span className="muted small">{a.streaming ? "answering…" : a.error ? "failed" : open[k] ? "hide" : "show answer"}</span>
                    </button>
                    {(open[k] || a.error) && <Answer {...a} />}
                  </div>
                );
              })}
            </div>
            {s.stage === "judging" && !s.verdict?.text && <div className="muted">The judge is reading the answers…</div>}
            {s.verdict && (
              <div className="verdict">
                <div className="verdict-head">Council verdict <span className="muted small">judge: {name(s.verdict.model)}</span></div>
                <Answer {...s.verdict} />
              </div>
            )}
          </div>
        ))}
      </div>
      <Composer onSend={send} onStop={r.stop} busy={r.busy} placeholder="Put a question to the council…"
        disabled={members.length < 2 ? "Add at least two members" : !judge ? "Choose a judge" : undefined} />
    </div>
  );
}
export default function CouncilPage() { return <Suspense><CouncilInner /></Suspense>; }
