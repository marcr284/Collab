"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, isFree, type Model, type Settings, type RouteCategory } from "./types";
import { loadSettings, saveSettings, listConversations, type ConversationRow } from "./db";

// First match that exists on OpenRouter wins. Used only until you choose your own in Settings.
const SUGGESTED: Record<RouteCategory | "chat" | "judge" | "router", string[]> = {
  coding: ["anthropic/claude-sonnet-4.5", "anthropic/claude-sonnet-4", "openai/gpt-5", "openai/gpt-4.1"],
  writing: ["anthropic/claude-sonnet-4.5", "openai/gpt-5", "openai/gpt-4o"],
  reasoning: ["openai/gpt-5", "google/gemini-2.5-pro", "anthropic/claude-opus-4.1", "openai/o3"],
  creative: ["anthropic/claude-sonnet-4.5", "openai/gpt-4o", "google/gemini-2.5-pro"],
  quick: ["google/gemini-2.5-flash", "openai/gpt-4o-mini", "anthropic/claude-haiku-4.5"],
  chat: ["anthropic/claude-sonnet-4.5", "anthropic/claude-sonnet-4", "openai/gpt-4o"],
  judge: ["anthropic/claude-sonnet-4.5", "openai/gpt-5", "google/gemini-2.5-pro"],
  router: ["google/gemini-2.5-flash", "openai/gpt-4o-mini", "anthropic/claude-haiku-4.5"]
};

type Status = { keyConfigured: boolean; keyHint: string | null; credits: { total?: number; used?: number } | null; email: string } | null;

type Ctx = {
  models: Model[]; modelsError: string;
  available: Model[];               // filtered by free-only toggle
  byId: (id: string) => Model | undefined;
  name: (id: string) => string;
  settings: Settings; update: (patch: Partial<Settings>) => void; settingsLoaded: boolean;
  suggest: (slot: keyof typeof SUGGESTED) => string;
  status: Status; refreshStatus: () => void;
  recent: ConversationRow[]; refreshRecent: () => void;
  sessionCost: number; addCost: (c: number) => void;
};

const C = createContext<Ctx | null>(null);
export const useCollab = () => { const c = useContext(C); if (!c) throw new Error("no provider"); return c; };

export function CollabProvider({ children }: { children: React.ReactNode }) {
  const [models, setModels] = useState<Model[]>([]);
  const [modelsError, setModelsError] = useState("");
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [recent, setRecent] = useState<ConversationRow[]>([]);
  const [sessionCost, setSessionCost] = useState(0);
  const saveTimer = useRef<any>(null);

  useEffect(() => {
    fetch("/api/models").then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(j => setModels(j.models || []))
      .catch(() => setModelsError("Couldn't load the model list."));
    Promise.race([loadSettings(), new Promise<null>(r => setTimeout(() => r(null), 5000))]).then(s => { if (s) setSettings({ ...DEFAULT_SETTINGS, ...s, routes: { ...(s.routes || {}) } }); setLoaded(true); })
      .catch(() => setLoaded(true));
  }, []);

  const refreshStatus = useCallback(() => {
    fetch("/api/status").then(r => r.ok ? r.json() : null).then(setStatus).catch(() => {});
  }, []);
  const refreshRecent = useCallback(() => { listConversations(30).then(setRecent).catch(() => {}); }, []);
  useEffect(() => { refreshStatus(); refreshRecent(); }, [refreshStatus, refreshRecent]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch };
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => saveSettings(next).catch(() => {}), 500);
      return next;
    });
  }, []);

  const map = useMemo(() => new Map(models.map(m => [m.id, m])), [models]);
  const byId = useCallback((id: string) => map.get(id), [map]);
  const name = useCallback((id: string) => map.get(id)?.name || id, [map]);
  const available = useMemo(() => settings.freeOnly ? models.filter(isFree) : models, [models, settings.freeOnly]);

  const suggest = useCallback((slot: keyof typeof SUGGESTED) => {
    if (settings.freeOnly) {
      const free = models.filter(isFree);
      const pref = ["llama", "deepseek", "qwen", "gemini", "mistral"];
      for (const p of pref) { const m = free.find(f => f.id.includes(p)); if (m) return m.id; }
      return free[0]?.id || "";
    }
    return SUGGESTED[slot].find(id => map.has(id)) || models[0]?.id || "";
  }, [models, map, settings.freeOnly]);

  const addCost = useCallback((c: number) => setSessionCost(x => x + c), []);

  return (
    <C.Provider value={{ models, modelsError, available, byId, name, settings, update, settingsLoaded, suggest, status, refreshStatus, recent, refreshRecent, sessionCost, addCost }}>
      {children}
    </C.Provider>
  );
}
