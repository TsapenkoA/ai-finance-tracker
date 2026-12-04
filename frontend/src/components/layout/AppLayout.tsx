import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { getHealth } from "../../api/health";
import { Icon } from "../ui/Icon";
import { Brand } from "./Brand";
import { Navigation } from "./Navigation";
import { AssistantPage } from "../../features/assistant/AssistantPage";
import { useOnline } from "../feedback/QueryStatus";

export function AppLayout() {
  const path = useLocation().pathname;
  const isTransactions = path === "/transactions";
  const isDashboard = path === "/";
  const isAssistant = path === "/assistant";
  const online = useOnline();
  useEffect(() => {
    document.title = isTransactions
      ? "FinTrack — Transactions"
      : "FinTrack — AI Finance Tracker";
  }, [isTransactions]);
  const health = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => getHealth(signal),
    refetchInterval: 30_000,
  });
  const connected = online && health.isSuccess && health.data.status === "ok";

  return (
    <div
      className={
        isTransactions
          ? "transactions-shell"
          : isDashboard
            ? "dashboard-shell"
            : isAssistant ? "assistant-shell" : undefined
      }
    >
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="app-header">
        <div className="header-content">
          <Brand compact={isTransactions || isDashboard} />
          <Navigation />
          {!isTransactions && !isDashboard && (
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
              {!online ? "Offline" : health.isPending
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
        </div>
      </header>
      <main id="main" className="main-content" tabIndex={-1}>
        <Outlet />
        <div hidden={!isAssistant} className="assistant-route">
          <AssistantPage active={isAssistant} />
        </div>
      </main>
    </div>
  );
}
