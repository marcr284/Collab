"use client";
import { useState } from "react";
import { CollabProvider, useCollab } from "@/lib/store";
import Sidebar from "@/components/Sidebar";
import Icon from "@/components/Icon";
import Logo from "@/components/Logo";
import Link from "next/link";

function KeyBanner() {
  const { status } = useCollab();
  if (!status || status.keyConfigured) return null;
  return <div className="banner">The OpenRouter key isn't set on the server yet. Add <code>OPENROUTER_API_KEY</code> in Vercel, then redeploy. <Link href="/settings">Details</Link></div>;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <CollabProvider>
      <div className="shell">
        <Sidebar open={open} onClose={() => setOpen(false)} />
        {open && <div className="scrim" onClick={() => setOpen(false)} />}
        <main className="main">
          <div className="mobile-bar">
            <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
            <Logo size={22} />
          </div>
          <KeyBanner />
          {children}
        </main>
      </div>
    </CollabProvider>
  );
}
