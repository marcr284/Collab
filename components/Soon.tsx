import PageHead from "./Page";
export default function Soon({ title, text, bullets }: { title: string; text: string; bullets: string[] }) {
  return (
    <div className="page">
      <PageHead title={title} sub={text} />
      <div className="soon-card">
        <span className="soon big">Coming in Phase 3</span>
        <ul>{bullets.map(b => <li key={b}>{b}</li>)}</ul>
      </div>
    </div>
  );
}
