"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { listConversations, deleteConversation, type ConversationRow } from "@/lib/db";
import { useCollab } from "@/lib/store";
import PageHead from "@/components/Page";
import Icon from "@/components/Icon";

export default function Recent() {
  const { refreshRecent, name } = useCollab();
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => listConversations(200, q).then(setRows), 200); return () => clearTimeout(t); }, [q]);
  const del = async (id: string) => { await deleteConversation(id); setRows(r => r.filter(x => x.id !== id)); setConfirm(null); refreshRecent(); };
  return (
    <div className="page">
      <PageHead title="Recent work" sub="Everything you've run in Collab, newest first." />
      <input className="search" placeholder="Search by title…" value={q} onChange={e => setQ(e.target.value)} />
      <div className="recent-list">
        {rows.map(c => (
          <div key={c.id} className="recent-row">
            <span className={`mode-tag m-${c.mode}`}>{c.mode}</span>
            <Link href={`/c/${c.id}`} className="grow ellipsis">{c.title}</Link>
            <span className="muted small ellipsis models-col">{c.models.map(name).join(", ")}</span>
            <span className="muted small">{new Date(c.updated_at).toLocaleString()}</span>
            {confirm === c.id
              ? <><button className="btn xs danger" onClick={() => del(c.id)}>Delete</button><button className="btn xs ghost" onClick={() => setConfirm(null)}>Cancel</button></>
              : <button className="icon-btn" aria-label="Delete" onClick={() => setConfirm(c.id)}><Icon name="trash" size={16} /></button>}
          </div>
        ))}
        {!rows.length && <div className="empty">Nothing saved yet{q ? " for that search" : ""}.</div>}
      </div>
    </div>
  );
}
