"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRun, type Out } from "@/lib/useRun";
import ModelPicker from "@/components/ModelPicker";
import Composer from "@/components/Composer";
import Answer from "@/components/Answer";
import Question from "@/components/Question";
import PageHead from "@/components/Page";
import type { Msg } from "@/lib/types";

type Turn = { role: "user" | "assistant"; text: string; out?: Out };

function ChatInner() {
  const r = useRun("chat");
  const { settings, update, suggest, name, settingsLoaded, models } = r.ctx;
  const [turns, setTurns] = useState<Turn[]>([]);
  const model = settings.chatModel || suggest("chat");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!r.loaded) return;
    setTurns(r.loaded.filter(m => m.role === "user" || m.role === "assistant").map(m =>
      m.role === "user" ? { role: "user", text: m.content } : { role: "assistant", text: m.content, out: { model: m.model || "", text: m.content, meta: m.meta?.display } }));
  }, [r.loaded]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [turns]);

  const send = async (prompt: string) => {
    r.start();
    const history: Msg[] = [...r.system(), ...turns.map(t => ({ role: t.role, content: t.text } as Msg)), { role: "user", content: prompt }];
    setTurns(t => [...t, { role: "user", text: prompt }, { role: "assistant", text: "", out: { model, text: "", streaming: true } }]);
    const cid = await r.ensureConv(prompt, [model]);
    r.saveUser(cid, prompt);
    await r.runOne(model, history, o => setTurns(t => { const n = [...t]; n[n.length - 1] = { role: "assistant", text: o.text, out: o }; return n; }), cid);
    r.end();
  };

  return (
    <div className="page">
      <PageHead title="Chat" sub="One model, one conversation. Switch models any time; the conversation carries over.">
        {settingsLoaded && models.length > 0 && <ModelPicker single value={model ? [model] : []} onChange={v => update({ chatModel: v[0] })} />}
      </PageHead>
      <div className="thread">
        {!turns.length && <div className="empty">Ask {model ? name(model) : "a model"} anything to start.</div>}
        {turns.map((t, i) => t.role === "user"
          ? <Question key={i} text={t.text} className="bubble-user" />
          : <div key={i} className="bubble-ai"><div className="who">{name(t.out?.model || "")}</div><Answer {...(t.out as Out)} question={turns[i - 1]?.role === "user" ? turns[i - 1].text : undefined} /></div>)}
        <div ref={endRef} />
      </div>
      <Composer onSend={send} onStop={r.stop} busy={r.busy} disabled={!model ? "Choose a model first" : undefined} />
    </div>
  );
}
export default function ChatPage() { return <Suspense><ChatInner /></Suspense>; }
