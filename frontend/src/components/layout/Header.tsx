import { useQuery } from "@tanstack/react-query";
import { getHealth } from "../../api/health";
import { useOnline } from "../feedback/QueryStatus";
import { ThemeToggle } from "../ui/ThemeToggle";
import { Icon } from "../ui/Icon";
import { Brand } from "./Brand";
import { BottomNavigation } from "./BottomNavigation";

export function Header({
  showConnection = false,
}: {
  showConnection?: boolean;
}) {
  const online = useOnline();
  const health = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => getHealth(signal),
    refetchInterval: 30_000,
  });
  const connected = online && health.isSuccess && health.data.status === "ok";

  return (
    <header className="app-header">
      <div className="header-content">
        <Brand compact={!showConnection} />
        <BottomNavigation />
        <div className="header-actions">
          {showConnection && (
            <div className="connection-status" role="status">
              <span
                className={`connection-indicator ${connected ? "is-connected" : ""}`}
                aria-hidden="true"
              >
                <Icon
                  name={health.isPending ? "loader" : "connection"}
                  className={health.isPending ? "spinner" : undefined}
                />
              </span>
              {!online
                ? "Offline"
                : health.isPending
                  ? "Connecting…"
                  : connected
                    ? "Connected"
                    : "Connection unavailable"}
              {health.isError && (
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => void health.refetch()}
                  disabled={health.isFetching}
                >
                  {health.isFetching ? "Retrying…" : "Retry"}
                </button>
              )}
            </div>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
