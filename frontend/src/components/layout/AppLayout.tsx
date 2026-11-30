import { useQuery } from "@tanstack/react-query";
import { Outlet } from "react-router-dom";

import { getHealth } from "../../api/health";
import { Navigation } from "./Navigation";

export function AppLayout() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => getHealth(signal),
    refetchInterval: 30_000,
  });
  const connected = health.isSuccess && health.data.status === "ok";

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="app-header">
        <div className="header-content">
          <span className="brand">AI Finance Tracker</span>
          <Navigation />
        </div>
      </header>
      <main id="main" className="main-content">
        <div className="connection-status" role="status">
          {health.isPending
            ? "Connecting…"
            : connected
              ? "Connected"
              : "Connection unavailable"}
          {health.isError && (
            <button type="button" onClick={() => void health.refetch()} disabled={health.isFetching}>
              {health.isFetching ? "Retrying…" : "Retry"}
            </button>
          )}
        </div>
        <Outlet />
      </main>
    </>
  );
}
