"use client";
import { useState } from "react";
import Markdown from "./Markdown";
import Icon from "./Icon";

export default function Answer({ text, streaming, error, meta, question }: { text: string; streaming?: boolean; error?: string; meta?: string; question?: string }) {
  const [copied, setCopied] = useState(false);
  const [copiedBoth, setCopiedBoth] = useState(false);
  if (error) return <div className="answer error">{error}</div>;
  return (
    <div className={`answer${streaming ? " streaming" : ""}`}>
      {text ? <Markdown text={text} /> : streaming ? <span className="muted">Thinking…</span> : null}
      {!streaming && text && (
        <div className="answer-foot">
          <span className="muted">{meta}</span>
          <span className="foot-actions">
          {question && (
            <button className="btn ghost xs" title="Copy the question and this answer" onClick={() => navigator.clipboard.writeText(`Question:\n${question}\n\nAnswer:\n${text}`).then(() => { setCopiedBoth(true); setTimeout(() => setCopiedBoth(false), 1200); }).catch(() => {})}>
              <Icon name="copy" size={12} /> {copiedBoth ? "Copied" : "Copy Q&A"}
            </button>
          )}
          <button className="btn ghost xs" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); }).catch(() => {})}>
            <Icon name="copy" size={12} /> {copied ? "Copied" : "Copy"}
          </button>
          </span>
        </div>
      )}
    </div>
  );
}
