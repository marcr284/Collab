import type { Msg, Usage, Model } from "./types";

/** Calls the Collab server, which calls OpenRouter with the server-held key, and streams the answer. */
export async function streamChat(
  model: string,
  messages: Msg[],
  onDelta: (full: string) => void,
  signal?: AbortSignal
): Promise<{ text: string; usage: Usage | null }> {
  const res = await fetch("/api/chat", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages })
  });
  if (!res.ok || !res.body) {
    let msg = `Error ${res.status}`;
    try { const j = await res.json(); msg = (typeof j.error === "string" ? j.error : j.error?.message) || msg; } catch {}
    throw new Error(msg);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", full = "", usage: Usage | null = null;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      let j: any;
      try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw new Error(j.error.message || "Model error");
      const d = j.choices?.[0]?.delta?.content;
      if (d) { full += d; onDelta(full); }
      if (j.usage) usage = j.usage;
    }
  }
  return { text: full, usage };
}

export function costOf(model: Model | undefined, usage: Usage | null) {
  if (!usage) return 0;
  if (typeof usage.cost === "number") return usage.cost;
  if (!model) return 0;
  return (usage.prompt_tokens || 0) * model.prompt + (usage.completion_tokens || 0) * model.completion;
}

export function fmtCost(c: number) { return "$" + (c < 0.01 ? c.toFixed(4) : c.toFixed(3)); }
