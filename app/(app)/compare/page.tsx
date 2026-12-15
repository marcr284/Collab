"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { touchConversation } from "@/lib/db";
import { useRun, type Out } from "@/lib/useRun";
import ModelPicker from "@/components/ModelPicker";
import Composer from "@/components/Composer";
import Answer from "@/components/Answer";
import PageHead from "@/components/Page";
import type { Msg } from "@/lib/types";
import { estimateCost, type PickResult } from "@/lib/pick-shared";
import { fmtCost } from "@/lib/stream";

type Round = { prompt: string; answers: Record<string, Out>; models: string[]; notes: string[] };
type Verdict = { round: number; out: Out; key: Record<string, string> };
type Proposal = { prompt: string; data: PickResult; models: string[] };

const LETTERS = "ABCD";
const MIN_OK = 3; // a comparison always aims for at least three working answers
const COUNCIL_SYSTEM = `You are the impartial chair of a review panel. Several AI models answered the same question. Their names are hidden: refer to them only as Answer A, Answer B and so on. Judge substance only. Ignore length, tone, formatting and any claim about who wrote an answer.

Score each answer from 1 to 10 on:
- Correctness: is it accurate and complete?
- Practicality: can the person act on it as written, with realistic effort and cost?
- Logic: is the reasoning sound and consistent?

Reply in markdown with exactly these sections:
## Scores
A table with columns: Answer | Correctness | Practicality | Logic | Total
## Winner
Name the single best answer and say in two or three sentences why it beats the others. If two are effectively tied, say so and choose the more practical.
## Concerns
Real errors, risky advice or unsupported claims, by answer letter. Write "None found" if there are none.
## Final answer
The best answer to the question, built from the strongest parts of the answers. If the winner is already best, restate it cleanly. Do not add facts that no answer supports; where the answers are uncertain, say so.`;

function CompareInner() {
  const r = useRun("compare");
  const { settings, update, name, settingsLoaded, models, byId, suggest } = r.ctx;
  const [rounds, setRounds] = useState<Round[]>([]);
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [smartModels, setSmartModels] = useState<string[]>([]);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [picking, setPicking] = useState(false);
  const [pickError, setPickError] = useState("");
  const [failedPrompt, setFailedPrompt] = useState("");
  const [judgeOverride, setJudgeOverride] = useState("");
  const [needMore, setNeedMore] = useState(false);

  const smart = settings.smartPickOn;
  const picked = smart ? smartModels : settings.compareModels;
  const judge = judgeOverride || settings.councilJudge || suggest("judge");

  useEffect(() => {
    if (!r.loaded || !settingsLoaded) return;
    const rs: Round[] = [];
    const vs: Verdict[] = [];
    r.loaded.forEach(m => {
      if (m.role === "user") rs.push({ prompt: m.content, answers: {}, models: [], notes: [] });
      else if (m.role === "assistant" && rs.length && m.model) { const rd = rs[rs.length - 1]; rd.answers[m.model] = { model: m.model, text: m.content, meta: m.meta?.display }; if (!rd.models.includes(m.model)) rd.models.push(m.model); }
      else if (m.role === "verdict" && rs.length)
        vs.push({ round: typeof m.meta?.round === "number" ? m.meta.round : rs.length - 1, out: { model: m.model || "", text: m.content, meta: m.meta?.display }, key: m.meta?.key || {} });
    });
    // A refresh mid-run leaves a saved question with few or no answers; bring back the models it was sent to.
    if (rs.length && r.convModels.length) {
      const last = rs[rs.length - 1];
      const answered = Object.keys(last.answers);
      // Show the models that answered; if too few did, add back the ones this question was sent to so they can be re-run.
      last.models = answered.length >= 3 ? answered.slice(0, 4) : Array.from(new Set([...answered, ...r.convModels])).slice(0, 4);
    }
    setRounds(rs); setVerdicts(vs);
    if (rs.length) {
      const ms = Object.keys(rs[rs.length - 1].answers).slice(0, 4);
      if (ms.length) { if (smart) setSmartModels(ms); else update({ compareModels: ms }); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.loaded, settingsLoaded]);

  const fetchBackups = async (prompt: string, exclude: string[]): Promise<string[]> => {
    try {
      const res = await fetch("/api/pick-models", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, routerModel: settings.routerModel || suggest("router"), freeOnly: settings.freeOnly, maxCost: 0, systemChars: settings.systemPrompt.length, exclude })
      });
      if (!res.ok) return [];
      const j: PickResult = await res.json();
      return [...(j.picks || []), ...(j.backups || [])].map(p => p.id).filter(id => !exclude.includes(id));
    } catch { return []; }
  };

  const runRound = async (prompt: string, ids: string[], backupPool?: string[], resumeIdx?: number) => {
    r.start();
    const resuming = resumeIdx !== undefined;
    const idx = resuming ? resumeIdx! : rounds.length;
    const patch = (fn: (rd: Round) => Round) => setRounds(rs => { const n = [...rs]; n[idx] = fn(n[idx]); return n; });
    let cid: string | null;
    if (resuming) cid = r.convId;
    else {
      setRounds(rs => [...rs, { prompt, answers: {}, models: ids, notes: [] }]);
      cid = await r.ensureConv(prompt, ids);
      r.saveUser(cid, prompt);
    }
    const attempt = async (id: string) => {
      const hist: Msg[] = [...r.system()];
      rounds.slice(0, idx).forEach(rd => { if (rd.answers[id]?.text) hist.push({ role: "user", content: rd.prompt }, { role: "assistant", content: rd.answers[id].text }); });
      hist.push({ role: "user", content: prompt });
      const out = await r.runOne(id, hist, o => patch(rd => ({ ...rd, answers: { ...rd.answers, [id]: o } })), cid);
      return { id, out };
    };
    let results = await Promise.all(ids.map(attempt));
    // A model that errors or comes back empty is swapped for a backup, so the comparison keeps its numbers.
    let pool: string[] | null = backupPool ?? null;
    const used = new Set(ids);
    for (let pass = 0; pass < 3; pass++) {
      const failed = results.filter(x => x.out.error && x.out.error !== "Stopped.");
      if (!failed.length || results.some(x => x.out.error === "Stopped.")) break;
      if (pool === null) pool = await fetchBackups(prompt, [...used]);
      const subs: { failed: string; reason: string; sub: string }[] = [];
      for (const f of failed) {
        const sub = pool.find(id => !used.has(id));
        if (!sub) continue;
        used.add(sub); subs.push({ failed: f.id, reason: (f.out.error || "").replace(/^Error:\s*/, ""), sub });
      }
      if (!subs.length) break;
      patch(rd => ({
        ...rd,
        models: rd.models.map(m => subs.find(x => x.failed === m)?.sub ?? m),
        notes: [...rd.notes, ...subs.map(x => `${name(x.failed)} didn't give an answer (${x.reason.slice(0, 120)}), so Collab used ${name(x.sub)} instead.`)]
      }));
      const fresh = await Promise.all(subs.map(x => attempt(x.sub)));
      results = [...results.filter(x => !subs.some(y => y.failed === x.id)), ...fresh];
    }
    const working = results.filter(x => !x.out.error).length;
    if (working < Math.min(MIN_OK, ids.length) && !results.some(x => x.out.error === "Stopped."))
      patch(rd => ({ ...rd, notes: [...rd.notes, `Only ${working} model${working === 1 ? "" : "s"} could answer this time, and no more backups were available. Try again in a moment.`] }));
    if (cid && !resuming) { const okIds = results.filter(x => !x.out.error).map(x => x.id); if (okIds.length) touchConversation(cid, okIds.slice(0, 4)); }
    r.end();
  };

  const resume = () => {
    if (latest < 0) return;
    const rd = rounds[latest];
    const missing = rd.models.filter(id => !rd.answers[id]?.text);
    if (missing.length) runRound(rd.prompt, missing, undefined, latest);
  };

  const send = async (prompt: string) => {
    if (!smart) {
      if (settings.compareModels.length < MIN_OK) { setNeedMore(true); return; }
      setNeedMore(false);
      return runRound(prompt, settings.compareModels);
    }
    setPicking(true); setPickError(""); setFailedPrompt(""); setProposal(null);
    try {
      const res = await fetch("/api/pick-models", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, routerModel: settings.routerModel || suggest("router"), freeOnly: settings.freeOnly, maxCost: settings.compareCostCap, systemChars: settings.systemPrompt.length })
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `Error ${res.status}`);
      if (!j.picks?.length) throw new Error((j.notes || []).join(" ") || "No models could be picked.");
      setProposal({ prompt, data: j, models: j.picks.map((p: any) => p.id) });
    } catch (e: any) {
      setPickError(e?.message || "Smart pick failed."); setFailedPrompt(prompt);
    } finally { setPicking(false); }
  };

  const confirm = () => {
    if (!proposal || proposal.models.length < MIN_OK) return;
    const { prompt, models: ids } = proposal;
    setSmartModels(ids); setProposal(null);
    runRound(prompt, ids, (proposal.data.backups || []).map(b => b.id).filter(id => !ids.includes(id)));
  };

  const latest = rounds.length - 1;
  const cols = latest >= 0 && rounds[latest].models.length ? rounds[latest].models : picked;
  const interrupted = latest >= 0 && !r.busy && !picking && rounds[latest].models.some(id => !rounds[latest].answers[id]);
  const done = latest >= 0 ? Object.values(rounds[latest].answers).filter(a => a.text && !a.streaming && !a.error) : [];
  const anyStreaming = latest >= 0 && Object.values(rounds[latest].answers).some(a => a.streaming);
  const canCouncil = !r.busy && !anyStreaming && done.length >= 2 && !!judge;

  const council = async () => {
    const idx = latest, rd = rounds[idx];
    const entries = done.map(a => ({ model: a.model, text: a.text.slice(0, 12000) })).sort(() => Math.random() - 0.5);
    const key: Record<string, string> = {};
    entries.forEach((e, i) => { key[LETTERS[i]] = e.model; });
    const body = entries.map((e, i) => `### Answer ${LETTERS[i]}\n${e.text}`).join("\n\n");
    const earlier = rounds.slice(0, idx).map(x => `- ${x.prompt.slice(0, 200)}`).join("\n");
    const msgs: Msg[] = [
      { role: "system", content: COUNCIL_SYSTEM },
      { role: "user", content: `${earlier ? `Earlier questions in this conversation, for context only:\n${earlier}\n\n` : ""}Question:\n${rd.prompt}\n\n${body}` }
    ];
    const vi = verdicts.length;
    setVerdicts(v => [...v, { round: idx, key, out: { model: judge, text: "", streaming: true } }]);
    r.start();
    await r.runOne(judge, msgs, o => setVerdicts(vs => { const n = [...vs]; n[vi] = { ...n[vi], out: o }; return n; }), r.convId, "verdict", { round: idx, key });
    r.end();
  };

  const estFor = (id: string) => { const m = byId(id); return m && proposal ? estimateCost(m, proposal.prompt.length, settings.systemPrompt.length, proposal.data.difficulty) : 0; };
  const propTotal = proposal ? proposal.models.reduce((s, id) => s + estFor(id), 0) : 0;
  const overCap = !!proposal && settings.compareCostCap > 0 && propTotal > settings.compareCostCap;

  return (
    <div className="page">
      <PageHead title="Compare" sub="Send one prompt to up to four models and read the answers side by side.">
        {settingsLoaded && models.length > 0 && (
          <div className={smart ? "dimmed" : ""} title={smart ? "Used when Smart pick is off" : undefined}>
            <ModelPicker value={settings.compareModels} onChange={v => update({ compareModels: v })} max={4} />
          </div>
        )}
        <button className="smart-toggle" onClick={() => update({ smartPickOn: !smart })} aria-pressed={smart}
          title="Collab reads your question and picks the cheapest models that suit it">
          <span className={`switch${smart ? " on" : ""}`}><span /></span> Smart pick
        </button>
      </PageHead>

      {smart && !proposal && (
        <div className="smart-note muted small">
          Smart pick is on, so Collab chooses the cheapest suitable models for each question and shows you its picks before anything runs. Turn it off to use the models you chose above.
          {" "}Cost cap per comparison: {settings.compareCostCap > 0 ? `$${settings.compareCostCap.toFixed(2)}` : "none"} · <Link href="/settings#smart">change</Link>
        </div>
      )}

      {picking && <div className="proposal"><span className="muted">Reading your question and choosing models…</span></div>}

      {pickError && (
        <div className="proposal">
          <div className="warn-text">Smart pick couldn't choose models: {pickError}</div>
          <div className="proposal-actions">
            {failedPrompt && <button className="btn sm" onClick={() => send(failedPrompt)}>Try again</button>}
            <button className="btn ghost sm" onClick={() => { setPickError(""); update({ smartPickOn: false }); }}>Turn off Smart pick and choose myself</button>
          </div>
        </div>
      )}

      {proposal && (
        <div className="proposal">
          <div className="proposal-head">
            <b>Smart pick</b>
            <span className="tag">{proposal.data.category}</span>
            <span className="tag">{proposal.data.difficulty}</span>
            <span className="muted small">{proposal.data.reason}{proposal.data.method === "rules" ? " (rule-based read)" : ""}</span>
          </div>
          <div className="pick-list">
            {proposal.models.map(id => {
              const p = proposal.data.picks.find(x => x.id === id);
              return (
                <div key={id} className="pick-row">
                  <b>{name(id)}</b>
                  <span className="muted small grow">{p ? p.why : "Added by you."}</span>
                  <span className="muted small">~{fmtCost(estFor(id))}</span>
                </div>
              );
            })}
          </div>
          <ModelPicker label="Change picks" value={proposal.models} onChange={v => setProposal(p => p && { ...p, models: v })} max={4} />
          {proposal.models.length < MIN_OK && <div className="warn-text">Compare needs at least three models. Add another in Change picks.</div>}
          {proposal.data.notes.map(n => <div key={n} className="warn-text">{n}</div>)}
          <div className="muted small">
            Estimated total ~{fmtCost(propTotal)}{settings.compareCostCap > 0 ? ` of your $${settings.compareCostCap.toFixed(2)} cap` : ""}. Estimates assume a typical answer length; real cost depends on what each model writes.
            {overCap && <span className="warn-text"> This is over your cap.</span>}
          </div>
          <div className="proposal-actions">
            <button className="btn primary" onClick={confirm} disabled={proposal.models.length < MIN_OK}>Run {proposal.models.length} model{proposal.models.length === 1 ? "" : "s"}</button>
            <button className="btn ghost" onClick={() => setProposal(null)}>Cancel</button>
          </div>
        </div>
      )}

      {!cols.length && !proposal && !picking && <div className="empty">{smart ? "Ask a question below. Collab will choose the models." : "Add two to four models above to compare them."}</div>}
      {rounds[latest]?.notes.map(n => <div key={n} className="warn-text" style={{ marginBottom: 8 }}>{n}</div>)}
      {interrupted && (
        <div className="proposal">
          <div className="warn-text">This question didn't finish. Leaving or refreshing the page stops the models that were still writing.</div>
          <div className="proposal-actions"><button className="btn primary" onClick={resume}>Run the missing models</button></div>
        </div>
      )}
      {needMore && <div className="warn-text" style={{ marginBottom: 8 }}>Compare needs at least three models (four is best). Add more above, or turn on Smart pick and Collab will choose them.</div>}
      {cols.length > 0 && (
        <div className="columns" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(260px, 1fr))` }}>
          {cols.map(id => (
            <section key={id} className="col">
              <header className="col-head"><b>{name(id)}</b><span className="muted small">{id}</span></header>
              <div className="col-body">
                {!rounds.length && <div className="muted small">Waiting for a prompt.</div>}
                {rounds.map((rd, i) => (
                  <div key={i}>
                    <div className="mini-user">{rd.prompt}</div>
                    {rd.answers[id] ? <Answer {...rd.answers[id]} /> : i === latest ? <div className="muted small">{r.busy ? "Waiting…" : "Didn't finish."}</div> : null}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {latest >= 0 && done.length > 0 && (
        <div className="council-bar">
          <div className="grow">
            <b>Not sure which answer to trust?</b>
            <div className="muted small">
              {done.length < 2 ? "The council needs at least two finished answers." : "A judge scores each answer on correctness, practicality and logic without seeing model names, then picks the best. You can choose a different judge below and ask again."}
            </div>
            <div style={{ marginTop: 8 }}>
              <ModelPicker label="Judge" single value={judge ? [judge] : []} onChange={v => setJudgeOverride(v[0])} />
            </div>
          </div>
          <button className="btn primary" onClick={council} disabled={!canCouncil}>
            {verdicts.some(v => v.round === latest) ? "Ask the council again" : "Ask the council"}
          </button>
        </div>
      )}

      {verdicts.map((v, i) => {
        const inPanel = Object.values(v.key).includes(v.out.model);
        return (
          <div key={i} className="verdict">
            <div className="verdict-head">Council verdict <span className="muted small">round {v.round + 1}: {rounds[v.round]?.prompt.slice(0, 70)}{(rounds[v.round]?.prompt.length || 0) > 70 ? "…" : ""} · judge: {name(v.out.model)}</span></div>
            <Answer {...v.out} />
            {!v.out.streaming && Object.keys(v.key).length > 0 && (
              <div className="muted small verdict-key">
                Key: {Object.entries(v.key).map(([l, id]) => `${l} = ${name(id)}`).join(" · ")}
                {inPanel && " · The judge also answered in this round, so its own answer may be slightly favored."}
              </div>
            )}
          </div>
        );
      })}

      <Composer onSend={send} onStop={r.stop} busy={r.busy || picking} placeholder={smart ? "Ask anything. Collab will choose the models…" : "Ask all selected models…"}
        disabled={!smart && !settings.compareModels.length ? "Add at least one model" : proposal ? "Confirm or cancel the picks above first" : undefined} />
    </div>
  );
}
export default function ComparePage() { return <Suspense><CompareInner /></Suspense>; }
