import { Link } from "react-router-dom";
import { Icon } from "../ui/Icon";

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
        <Icon name="chart" size={27} />
      </span>
      <span className="brand-copy">
        <strong>{name}</strong>
        {!compact && <span>AI Finance Tracker</span>}
      </span>
    </Link>
  );
}
