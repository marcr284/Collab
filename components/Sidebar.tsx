"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCollab } from "@/lib/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { fmtCost } from "@/lib/stream";
import Logo from "./Logo";
import Icon from "./Icon";
import ThemeSwitch from "./ThemeSwitch";

const NAV = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/orchestrator", label: "Orchestrator", icon: "spark", soon: true },
  { href: "/chat", label: "Chat", icon: "chat" },
  { href: "/playground", label: "Playground", icon: "sliders", soon: true },
  { href: "/compare", label: "Compare", icon: "compare" },
  { href: "/council", label: "Council", icon: "council" },
  { href: "/auto-route", label: "Auto-route", icon: "route" }
];

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  const router = useRouter();
  const { settings, update, recent, status, sessionCost } = useCollab();
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));

  const signOut = async () => { await supabaseBrowser().auth.signOut(); router.replace("/login"); };
  const initial = "M";

  return (
    <aside className={`sidebar${open ? " open" : ""}`}>
      <div className="sb-top">
        <Link href="/" onClick={onClose}><Logo /></Link>
      </div>
      <Link href="/chat?new=1" className="btn primary new-prompt" onClick={onClose}><Icon name="plus" /> New prompt</Link>

      <nav className="sb-nav">
        {NAV.map(n => (
          <Link key={n.href} href={n.href} onClick={onClose} className={`sb-link${active(n.href) ? " active" : ""}`}>
            <Icon name={n.icon} /> <span>{n.label}</span>
            {n.soon && <span className="soon">Soon</span>}
          </Link>
        ))}
      </nav>

      <button className="free-toggle" onClick={() => update({ freeOnly: !settings.freeOnly })} aria-pressed={settings.freeOnly}>
        <span className="ft-icon"><Icon name="gift" /></span>
        <span className="ft-text"><b>Use free models</b><small>{settings.freeOnly ? "Paid models hidden" : "No paid-model limit"}</small></span>
        <span className={`switch${settings.freeOnly ? " on" : ""}`}><span /></span>
      </button>

      <div className="sb-section">
        <span>Recent work</span>
        <span className="count">{recent.length}</span>
        <Link href="/recent" onClick={onClose} className="view-all">View all</Link>
      </div>
      <div className="sb-recent">
        {recent.slice(0, 6).map(c => (
          <Link key={c.id} href={`/c/${c.id}`} onClick={onClose} className={`sb-recent-item${path === `/c/${c.id}` ? " active" : ""}`} title={c.title}>
            <span className={`mode-dot m-${c.mode}`} /> {c.title}
          </Link>
        ))}
        {!recent.length && <div className="muted small pad-x">Your saved work will show here.</div>}
      </div>

      <div className="sb-bottom">
        <Link href="/settings" onClick={onClose} className={`sb-link${active("/settings") ? " active" : ""}`}><Icon name="gear" /> <span>Settings</span></Link>
        <ThemeSwitch compact />
        <div className="user-card">
          <span className="avatar">{initial}</span>
          <span className="uc-text"><b>Marc</b><small>{status?.email || ""}</small></span>
          <button className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out"><Icon name="logout" /></button>
        </div>
        <div className="muted small pad-x">This session: {fmtCost(sessionCost)}</div>
      </div>
    </aside>
  );
}
