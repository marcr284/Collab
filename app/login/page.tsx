"use client";
import { useActionState } from "react";
import { sendLink } from "./actions";
import Logo from "@/components/Logo";

export default function Login() {
  const [state, action, pending] = useActionState(sendLink, { ok: false, msg: "" });
  return (
    <div className="login">
      <form action={action} className="login-card">
        <Logo size={34} />
        <h1>Sign in to Collab</h1>
        <p className="muted">Many AI models, one workspace. We'll email you a secure sign-in link.</p>
        <input name="email" type="email" required placeholder="you@example.com" autoComplete="email" />
        <button className="btn primary wide" disabled={pending}>{pending ? "Sending…" : "Email me a link"}</button>
        {state.msg && <p className={state.ok ? "ok-text" : "warn-text"}>{state.msg}</p>}
      </form>
    </div>
  );
}
