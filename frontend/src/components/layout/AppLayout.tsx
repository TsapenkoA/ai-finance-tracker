import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { Header } from "./Header";
import { AssistantPage } from "../../features/assistant/AssistantPage";
import { TransactionsPage } from "../../features/transactions/TransactionsPage";

export function AppLayout() {
  const path = useLocation().pathname.replace(/\/+$/, "").toLowerCase() || "/";
  const isTransactions = path === "/transactions";
  const isDashboard = path === "/";
  const isAssistant = path === "/assistant";
  useEffect(() => {
    if (!isAssistant || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const resize = () => {
      document.documentElement.style.setProperty(
        "--app-height",
        `${viewport.height}px`,
      );
      document.documentElement.toggleAttribute(
        "data-keyboard-open",
        window.innerHeight - viewport.height > 120,
      );
    };
    resize();
    viewport.addEventListener("resize", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      document.documentElement.style.removeProperty("--app-height");
      document.documentElement.removeAttribute("data-keyboard-open");
    };
  }, [isAssistant]);
  useEffect(() => {
    document.title = isTransactions
      ? "FinTrack — Transactions"
      : "FinTrack — AI Finance Tracker";
  }, [isTransactions]);

  return (
    <div
      className={
        isTransactions
          ? "transactions-shell"
          : isDashboard
            ? "dashboard-shell"
            : isAssistant
              ? "assistant-shell"
              : undefined
      }
    >
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header showConnection={isAssistant} />
      <main id="main" className="main-content" tabIndex={-1}>
        <Outlet />
        <div hidden={!isTransactions}>
          <TransactionsPage active={isTransactions} />
        </div>
        <div hidden={!isAssistant} className="assistant-route">
          <AssistantPage active={isAssistant} />
        </div>
      </main>
    </div>
  );
}
