import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isAllowed } from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.exchangeCodeForSession(code);
    if (!error && isAllowed(data.user?.email)) return NextResponse.redirect(new URL("/", url.origin));
    await sb.auth.signOut();
  }
  return NextResponse.redirect(new URL("/login", url.origin));
}
