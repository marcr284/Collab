import { supabaseServer } from "./supabase/server";

export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
}

export function isAllowed(email?: string | null) {
  return !!email && allowedEmails().includes(email.toLowerCase());
}

/** Returns the signed-in, allow-listed user, or null. Use in every API route. */
export async function requireUser() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user || !isAllowed(data.user.email)) return null;
  return data.user;
}
