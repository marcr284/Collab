"use client";
import { useState } from "react";
import Icon from "./Icon";

export default function Composer({ onSend, onStop, busy, placeholder, disabled, extra }:
  { onSend: (t: string) => void; onStop: () => void; busy: boolean; placeholder?: string; disabled?: string; extra?: React.ReactNode }) {
  const [t, setT] = useState("");
  const send = () => { const v = t.trim(); if (!v || busy || disabled) return; onSend(v); setT(""); };
  return (
    <div className="composer">
      <textarea value={t} onChange={e => setT(e.target.value)} placeholder={placeholder || "Ask anything… (Enter to send, Shift+Enter for a new line)"}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} rows={3} />
      <div className="composer-bar">
        {extra}
        <span className="grow" />
        {disabled && <span className="warn-text">{disabled}</span>}
        {busy
          ? <button className="btn" onClick={onStop}><Icon name="stop" size={14} /> Stop</button>
          : <button className="btn primary" onClick={send} disabled={!t.trim() || !!disabled}>Send</button>}
      </div>
    </div>
  );
}
