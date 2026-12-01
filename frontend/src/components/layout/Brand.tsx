import { Link } from "react-router-dom";

export function Brand({
  name = "FinTrack",
  compact = false,
}: {
  name?: string;
  compact?: boolean;
}) {
  return (
    <Link className="brand" to="/" aria-label={`${name} home`}>
      <span className="brand-mark" aria-hidden="true">
        <svg width="27" height="27" viewBox="0 0 24 24" fill="currentColor">
          <rect x="3" y="14" width="4" height="7" rx="1" />
          <rect x="10" y="9" width="4" height="12" rx="1" />
          <rect x="17" y="3" width="4" height="18" rx="1" />
        </svg>
      </span>
      <span className="brand-copy">
        <strong>{name}</strong>
        {!compact && <span>AI Finance Tracker</span>}
      </span>
    </Link>
  );
}
