"use client";
import { useState } from "react";
import Icon from "./Icon";

/** A question shown in the thread: bold blue and slightly larger than the answers, with a copy button. */
export default function Question({ text, className = "mini-user" }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={`${className} q`}>
      <div className="q-text">{text}</div>
      <button className="btn ghost xs q-copy" title="Copy the question" aria-label="Copy the question"
        onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); }).catch(() => {})}>
        <Icon name="copy" size={12} /> {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
