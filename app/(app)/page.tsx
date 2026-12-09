"use client";
import Link from "next/link";
import { useCollab } from "@/lib/store";
import Icon from "@/components/Icon";

const CARDS = [
  { href: "/chat?new=1", icon: "chat", title: "Chat", text: "Talk with one model. Switch models mid-conversation." },
  { href: "/compare", icon: "compare", title: "Compare", text: "One prompt, up to four models, side by side." },
  { href: "/council", icon: "council", title: "Council", text: "Several models answer; a judge writes the final word." },
  { href: "/auto-route", icon: "route", title: "Auto-route", text: "Collab picks the right model for each prompt." }
];

export default function Home() {
  const { recent, status, models, settings } = useCollab();
  const left = status?.credits?.total != null ? (status.credits.total - (status.credits.used || 0)) : null;
  return (
    <div className="page">
      <div className="hero">
        <h1>Good to see you, Marc.</h1>
        <p className="muted">Many AI models, one workspace. Where do you want to start?</p>
      </div>
      <div className="cards">
        {CARDS.map(c => (
          <Link key={c.href} href={c.href} className="card">
            <span className="card-icon"><Icon name={c.icon} size={22} /></span>
            <b>{c.title}</b><span className="muted">{c.text}</span>
          </Link>
        ))}
      </div>
      <div className="stats">
        <div className="stat"><span className="muted small">Models available</span><b>{models.length || "…"}</b></div>
        <div className="stat"><span className="muted small">Free-model mode</span><b>{settings.freeOnly ? "On" : "Off"}</b></div>
        <div className="stat"><span className="muted small">OpenRouter credit left</span><b>{left != null ? `$${left.toFixed(2)}` : status?.keyConfigured ? "—" : "Key not set"}</b></div>
        <div className="stat"><span className="muted small">Saved conversations</span><b>{recent.length}</b></div>
      </div>
      {recent.length > 0 && (
        <>
          <h2 className="section-title">Pick up where you left off</h2>
          <div className="recent-list">
            {recent.slice(0, 5).map(c => (
              <Link key={c.id} href={`/c/${c.id}`} className="recent-row">
                <span className={`mode-tag m-${c.mode}`}>{c.mode}</span>
                <span className="grow ellipsis">{c.title}</span>
                <span className="muted small">{new Date(c.updated_at).toLocaleDateString()}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
