export default function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="logo">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="12" cy="16" r="8.5" fill="var(--brand)" opacity="0.9" />
        <circle cx="20" cy="16" r="8.5" fill="var(--brand-2)" opacity="0.85" />
      </svg>
      <span className="logo-word">collab</span>
    </span>
  );
}
