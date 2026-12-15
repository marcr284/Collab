"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useCollab } from "./store";
import { streamChat, costOf, fmtCost } from "./stream";
import { createConversation, addMessage, touchConversation, getConversation, type MessageRow } from "./db";
import type { Mode, Msg } from "./types";

export type Out = { text: string; streaming?: boolean; error?: string; meta?: string; model: string; extra?: any };

/** Shared plumbing for every work mode: conversation saving, abort, streaming one model. */
export function useRun(mode: Mode) {
  const ctx = useCollab();
  const params = useSearchParams();
  const [convId, setConvId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState<MessageRow[] | null>(null);
  const [convModels, setConvModels] = useState<string[]>([]);
  const ctrls = useRef<AbortController[]>([]);

  const cParam = params.get("c");
  const newParam = params.get("new");
  useEffect(() => {
    if (cParam) {
      getConversation(cParam).then(({ conv, msgs }) => { if (conv && conv.mode === mode) { setConvId(conv.id); setConvModels(conv.models || []); setLoaded(msgs); } });
    } else { setConvId(null); setConvModels([]); setLoaded([]); }
  }, [cParam, newParam, mode]);

  const ensureConv = useCallback(async (title: string, models: string[]) => {
    if (convId) { touchConversation(convId, models.length ? models : undefined); return convId; }
    try {
      const c = await createConversation(mode, title, models);
      setConvId(c.id);
      window.history.replaceState(null, "", `/${mode}?c=${c.id}`);
      ctx.refreshRecent();
      return c.id;
    } catch { return null; }
  }, [convId, mode, ctx]);

  const system = (): Msg[] => ctx.settings.systemPrompt.trim() ? [{ role: "system", content: ctx.settings.systemPrompt.trim() }] : [];

  /** Streams one model; calls onUpdate as text arrives. Never throws. */
  const runOne = useCallback(async (model: string, messages: Msg[], onUpdate: (o: Out) => void, saveTo?: string | null, role: "assistant" | "verdict" = "assistant", extra?: any): Promise<Out> => {
    const ctrl = new AbortController(); ctrls.current.push(ctrl);
    const t0 = performance.now();
    onUpdate({ model, text: "", streaming: true, extra });
    try {
      const { text, usage } = await streamChat(model, messages, full => onUpdate({ model, text: full, streaming: true, extra }), ctrl.signal);
      if (!text.trim()) throw new Error("The model returned an empty answer.");
      const cost = costOf(ctx.byId(model), usage); ctx.addCost(cost);
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      const meta = `${secs}s · ${usage?.prompt_tokens ?? "?"} in / ${usage?.completion_tokens ?? "?"} out · ${fmtCost(cost)}`;
      const out = { model, text, meta, extra };
      onUpdate(out);
      if (saveTo) addMessage({ conversation_id: saveTo, role, model, content: text, tokens_in: usage?.prompt_tokens ?? null, tokens_out: usage?.completion_tokens ?? null, cost, meta: { ...(extra || {}), display: meta } });
      return out;
    } catch (e: any) {
      const out = { model, text: "", error: e?.name === "AbortError" ? "Stopped." : `Error: ${e?.message || e}`, extra };
      onUpdate(out); return out;
    }
  }, [ctx]);

  const saveUser = (cid: string | null, text: string, meta?: any) => { if (cid) addMessage({ conversation_id: cid, role: "user", content: text, ...(meta ? { meta } : {}) }); };
  const stop = () => { ctrls.current.forEach(c => c.abort()); ctrls.current = []; };
  const start = () => { ctrls.current = []; setBusy(true); };
  const end = () => { setBusy(false); ctx.refreshRecent(); };

  return { ctx, convId, convModels, loaded, busy, start, end, stop, ensureConv, runOne, saveUser, system };
}
