"use server";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { isAllowed } from "@/lib/auth";

export async function sendLink(_: any, form: FormData): Promise<{ ok: boolean; msg: string }> {
  const email = String(form.get("email") || "").trim().toLowerCase();
  if (!email) return { ok: false, msg: "Enter your email." };
  // Same answer whether or not the address is allowed, so the page doesn't reveal who has access.
  const generic = { ok: true, msg: "If that address has access, a sign-in link is on its way. Check your inbox." };
  if (!isAllowed(email)) return generic;
  const h = await headers();
  const origin = h.get("origin") || `https://${h.get("host")}`;
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  if (error) return { ok: false, msg: error.message };
  return generic;
}
