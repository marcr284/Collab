import { supabaseBrowser } from "./supabase/client";
import type { Mode, Settings, Role } from "./types";

const sb = () => supabaseBrowser();

export type ConversationRow = { id: string; title: string; mode: Mode; models: string[]; created_at: string; updated_at: string };
export type MessageRow = {
  id: string; conversation_id: string; role: Role | "verdict"; model: string | null; content: string;
  tokens_in: number | null; tokens_out: number | null; cost: number | null; meta: any; created_at: string;
};

export async function createConversation(mode: Mode, title: string, models: string[]) {
  const { data, error } = await sb().from("conversations")
    .insert({ mode, title: title.slice(0, 120), models }).select().single();
  if (error) throw error;
  return data as ConversationRow;
}

export async function touchConversation(id: string, models?: string[]) {
  const patch: any = { updated_at: new Date().toISOString() };
  if (models) patch.models = models;
  await sb().from("conversations").update(patch).eq("id", id);
}

export async function addMessage(m: Partial<MessageRow> & { conversation_id: string; role: MessageRow["role"]; content: string }) {
  const { error } = await sb().from("messages").insert(m);
  if (error) console.error("save message failed", error.message);
}

export async function listConversations(limit = 50, search = "") {
  let q = sb().from("conversations").select("*").order("updated_at", { ascending: false }).limit(limit);
  if (search) q = q.ilike("title", `%${search}%`);
  const { data } = await q;
  return (data || []) as ConversationRow[];
}

export async function getConversation(id: string) {
  const { data: conv } = await sb().from("conversations").select("*").eq("id", id).single();
  const { data: msgs } = await sb().from("messages").select("*").eq("conversation_id", id).order("created_at");
  return { conv: conv as ConversationRow | null, msgs: (msgs || []) as MessageRow[] };
}

export async function deleteConversation(id: string) {
  await sb().from("conversations").delete().eq("id", id);
}

export async function loadSettings(): Promise<Partial<Settings> | null> {
  const { data } = await sb().from("settings").select("data").maybeSingle();
  return (data?.data as Partial<Settings>) || null;
}

export async function saveSettings(s: Settings) {
  const { data: u } = await sb().auth.getUser();
  if (!u.user) return;
  await sb().from("settings").upsert({ user_id: u.user.id, data: s, updated_at: new Date().toISOString() });
}
