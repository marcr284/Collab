export default function PageHead({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1><p className="muted">{sub}</p></div>
      <div className="page-tools">{children}</div>
    </div>
  );
}
