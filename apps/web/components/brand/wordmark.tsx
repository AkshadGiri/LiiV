/** The dots of both i's are nodes, joined to each other and to the V. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 74 30" role="img" aria-label="LiiV" className={className} fill="none">
      <g stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 5v20h11" />
        <path d="M24 13v12M36 13v12" />
        <path d="M48 5l10 20L68 5" />
      </g>
      <path d="M24 5h24" stroke="var(--accent)" strokeWidth="1.6" />
      <circle cx="24" cy="5" r="3" fill="var(--accent)" />
      <circle cx="36" cy="5" r="3" fill="var(--accent)" />
    </svg>
  );
}
