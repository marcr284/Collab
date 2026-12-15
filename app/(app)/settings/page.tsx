"use client";
import { useCollab } from "@/lib/store";
import ModelPicker from "@/components/ModelPicker";
import PageHead from "@/components/Page";
import ThemeSwitch from "@/components/ThemeSwitch";
import { ROUTE_CATEGORIES } from "@/lib/types";

export default function SettingsPage() {
  const { settings, update, status, suggest, settingsLoaded, models } = useCollab();
  if (!settingsLoaded || !models.length) return <div className="page"><div className="empty">Loading settings…</div></div>;
  const left = status?.credits?.total != null ? status.credits.total - (status.credits.used || 0) : null;
  return (
    <div className="page narrow">
      <PageHead title="Settings" sub="Changes save automatically." />

      <section className="set-card">
        <h2>OpenRouter key</h2>
        {status?.keyConfigured
          ? <p>Set on the server (ending <code>{status.keyHint}</code>). It never reaches your browser.{left != null && <> Credit left: <b>${left.toFixed(2)}</b>.</>}</p>
          : <p className="warn-text">Not set. In Vercel, open the Collab project → Settings → Environment Variables, add <code>OPENROUTER_API_KEY</code>, then redeploy.</p>}
        <p className="muted small">To change the key, update it in Vercel and redeploy. Collab never stores it in the database.</p>
      </section>

      <section className="set-card">
        <h2>Appearance</h2>
        <p className="muted small">Light, dark, or follow your device. This is remembered on this browser.</p>
        <div><ThemeSwitch /></div>
      </section>

      <section className="set-card">
        <h2>General</h2>
        <label className="row-label">
          <input type="checkbox" checked={settings.freeOnly} onChange={e => update({ freeOnly: e.target.checked })} />
          Use free models only (hides paid models everywhere)
        </label>
        <label className="field">System prompt for every mode (optional)
          <textarea rows={3} value={settings.systemPrompt} onChange={e => update({ systemPrompt: e.target.value })} placeholder="e.g. You are a concise advisor to a VP of IT, risk and compliance." />
        </label>
      </section>

      <section className="set-card">
        <h2>Default models</h2>
        <div className="set-grid">
          <span>Chat</span><ModelPicker single value={[settings.chatModel || suggest("chat")].filter(Boolean)} onChange={v => update({ chatModel: v[0] })} />
          <span>Compare</span><ModelPicker value={settings.compareModels} onChange={v => update({ compareModels: v })} max={4} />
          <span>Council members</span><ModelPicker value={settings.councilMembers} onChange={v => update({ councilMembers: v })} max={4} />
          <span>Council judge</span><ModelPicker single value={[settings.councilJudge || suggest("judge")].filter(Boolean)} onChange={v => update({ councilJudge: v[0] })} />
        </div>
      </section>

      <section className="set-card" id="smart">
        <h2>Smart pick (Compare)</h2>
        <p className="muted small">When on, Compare chooses the cheapest suitable models for each question and shows you its picks before running.</p>
        <label className="row-label">
          <input type="checkbox" checked={settings.smartPickOn} onChange={e => update({ smartPickOn: e.target.checked })} />
          Turn Smart pick on by default
        </label>
        <label className="field">Cost cap per comparison, in US dollars (0 = no cap)
          <input type="number" min={0} max={20} step={0.01} value={settings.compareCostCap}
            onChange={e => update({ compareCostCap: Math.min(20, Math.max(0, parseFloat(e.target.value) || 0)) })} style={{ maxWidth: 160 }} />
        </label>
        <p className="muted small">The cap guides which models are chosen, using estimated costs. It does not stop a run once you confirm it.</p>
      </section>

      <section className="set-card" id="routes">
        <h2>Auto-route</h2>
        <p className="muted small">Which model handles each kind of prompt. Blank slots use a sensible default.</p>
        <div className="set-grid">
          {ROUTE_CATEGORIES.map(c => (
            <div key={c.key} style={{ display: "contents" }}>
              <span>{c.label}<br /><small className="muted">{c.hint}</small></span>
              <ModelPicker single value={[settings.routes[c.key] || suggest(c.key)].filter(Boolean)} onChange={v => update({ routes: { ...settings.routes, [c.key]: v[0] } })} />
            </div>
          ))}
          <span>Router<br /><small className="muted">Reads the prompt and picks the kind. Use a fast, cheap model.</small></span>
          <ModelPicker single value={[settings.routerModel || suggest("router")].filter(Boolean)} onChange={v => update({ routerModel: v[0] })} />
        </div>
      </section>
    </div>
  );
}
