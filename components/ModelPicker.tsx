"use client";
import { useMemo, useState, useRef, useEffect } from "react";
import { useCollab } from "@/lib/store";
import { isFree } from "@/lib/types";
import Icon from "./Icon";

type Props = { value: string[]; onChange: (v: string[]) => void; max?: number; single?: boolean; label?: string };

export default function ModelPicker({ value, onChange, max = 4, single = false, label }: Props) {
  const { available, name, byId, settings } = useCollab();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, []);
  const list = useMemo(() => {
    const s = q.toLowerCase().trim();
    return available.filter(m => !s || m.id.toLowerCase().includes(s) || m.name.toLowerCase().includes(s)).slice(0, 150);
  }, [available, q]);

  const toggle = (id: string) => {
    if (single) { onChange([id]); setOpen(false); return; }
    if (value.includes(id)) onChange(value.filter(x => x !== id));
    else if (value.length < max) onChange([...value, id]);
  };

  return (
    <div className="picker" ref={ref}>
      {label && <span className="picker-label">{label}</span>}
      <div className="chips">
        {value.map(id => (
          <span className="chip" key={id} title={id}>
            {name(id)}
            {!single && <button aria-label={`Remove ${name(id)}`} onClick={() => toggle(id)}>×</button>}
          </span>
        ))}
        <button className="btn ghost sm" onClick={() => setOpen(o => !o)}>
          <Icon name="plus" size={14} /> {single ? (value.length ? "Change" : "Choose model") : `Add model${max > 1 ? ` (${value.length}/${max})` : ""}`}
        </button>
      </div>
      {open && (
        <div className="picker-pop">
          <input autoFocus placeholder={settings.freeOnly ? "Search free models…" : "Search 300+ models…"} value={q} onChange={e => setQ(e.target.value)} />
          <div className="picker-list">
            {list.map(m => {
              const on = value.includes(m.id);
              const full = !single && !on && value.length >= max;
              return (
                <button key={m.id} className={`picker-row${on ? " on" : ""}`} disabled={full} onClick={() => toggle(m.id)}>
                  <span className="pr-main"><span>{m.name}</span><span className="pr-id">{m.id}</span></span>
                  <span className="pr-price">{isFree(m) ? "free" : `$${(m.prompt * 1e6).toFixed(2)} / $${(m.completion * 1e6).toFixed(2)}`}</span>
                </button>
              );
            })}
            {!list.length && <div className="muted pad">No models match.</div>}
          </div>
          <div className="picker-foot muted">Price per million input / output tokens{value.some(v => !byId(v)) ? " · some saved models are hidden by the free filter" : ""}</div>
        </div>
      )}
    </div>
  );
}
