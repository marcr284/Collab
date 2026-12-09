"use client";
import { useState } from "react";
import Markdown from "./Markdown";
import Icon from "./Icon";

export default function Answer({ text, streaming, error, meta }: { text: string; streaming?: boolean; error?: string; meta?: string }) {
  const [copied, setCopied] = useState(false);
  if (error) return <div className="answer error">{error}</div>;
  return (
    <div className={`answer${streaming ? " streaming" : ""}`}>
      {text ? <Markdown text={text} /> : streaming ? <span className="muted">Thinking…</span> : null}
      {!streaming && text && (
        <div className="answer-foot">
          <span className="muted">{meta}</span>
          <button className="btn ghost xs" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); }).catch(() => {})}>
            <Icon name="copy" size={12} /> {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </div>
  );
}
