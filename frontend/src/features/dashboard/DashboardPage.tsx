import { PageHeader } from "../../components/layout/PageHeader";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSessionState } from "../../lib/useSessionState";
import { QueryStatus, useOnline } from "../../components/feedback/QueryStatus";
import { Link } from "react-router-dom";

import { getComparison, getDashboard } from "../../api/analytics";
import { errorMessage } from "../../api/client";
import { BalanceChart } from "../../components/charts/BalanceChart";
import { BalanceHistoryChart } from "../../components/charts/BalanceHistoryChart";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { LoadingState } from "../../components/feedback/LoadingState";
import { FinancialSummaryCard } from "../../components/ui/FinancialSummaryCard";
import { Icon } from "../../components/ui/Icon";
import { MonthPicker } from "../../components/ui/MonthPicker";
import { formatUsd } from "../../lib/currency";
import { today } from "../../lib/dates";
import { monthLabel, previousMonth } from "../../lib/months";
import { MonthlyComparison } from "./components/MonthlyComparison";
import { SpendingAnalysis } from "./components/SpendingAnalysis";

export function DashboardPage() {
  const [month, setMonth] = useSessionState(
    "fintrack-dashboard-month",
    today().slice(0, 7),
  );
  const [compareTo, setCompareTo] = useSessionState(
    "fintrack-dashboard-compare",
    previousMonth(month),
  );
  const [allTime, setAllTime] = useSessionState(
    "fintrack-dashboard-all",
    false,
  );
  const online = useOnline();
  const period = allTime ? "all" : month;
  const dashboard = useQuery({
    queryKey: ["dashboard", period],
    queryFn: ({ signal }) => getDashboard(period, signal),
    placeholderData: keepPreviousData,
  });
  const customComparison = !allTime && compareTo !== previousMonth(month);
  const comparison = useQuery({
    queryKey: ["analytics", "comparison", month, compareTo],
    queryFn: ({ signal }) => getComparison(month, compareTo, signal),
    enabled: customComparison,
  });
  const data = dashboard.data;
  const compared = customComparison
    ? comparison.data
    : data?.month === period
      ? data?.comparison
      : undefined;
  const needsBaseContext =
    !allTime && !!data?.total_transactions && compared?.previous === "0.00";
  const baseContext = useQuery({
    queryKey: ["dashboard", compareTo],
    queryFn: ({ signal }) => getDashboard(compareTo, signal),
    enabled: needsBaseContext,
  });
  const comparisonPending =
    dashboard.isPlaceholderData ||
    (customComparison && comparison.isPending) ||
    (needsBaseContext && baseContext.isPending);
  const comparisonError =
    customComparison && comparison.isError
      ? comparison.error
      : needsBaseContext && baseContext.isError
        ? baseContext.error
        : undefined;
  const missingMonths =
    data && !data.total_transactions
      ? [month]
      : needsBaseContext && baseContext.data?.total_transactions === 0
        ? [compareTo]
        : [];

  return (
    <section className="dashboard-page">
      <PageHeader
        title="Dashboard"
        description="Your financial overview and spending analysis."
      >
        <div className="dashboard-periods">
          <MonthPicker
            label="Selected month"
            value={month}
            disabled={allTime}
            onChange={(value) => {
              setMonth(value);
              setCompareTo(previousMonth(value));
            }}
          />
          {!allTime && (
            <MonthPicker
              label="Compare with"
              value={compareTo}
              onChange={setCompareTo}
            />
          )}
          <button
            type="button"
            className="button button-secondary all-time-button"
            aria-pressed={allTime}
            onClick={() => setAllTime(!allTime)}
          >
            <Icon name="calendarRange" />
            All time
          </button>
        </div>
      </PageHeader>
      <QueryStatus
        updating={dashboard.isFetching}
        previous={dashboard.isPlaceholderData}
      />
      {dashboard.isPending && online && (
        <LoadingState message="Loading your financial overview…" />
      )}
      {dashboard.isError && (
        <ErrorState
          message={`Could not load Dashboard. ${errorMessage(dashboard.error)}`}
          pending={dashboard.isFetching}
          onRetry={() => void dashboard.refetch()}
        />
      )}
      {data && (
        <>
          <div className="dashboard-totals">
            <FinancialSummaryCard
              label="Balance"
              value={formatUsd(data.balance)}
              icon="wallet"
              tone="balance"
              negative={data.balance.startsWith("-")}
            >
              <BalanceChart points={data.balance_series} />
            </FinancialSummaryCard>
            <FinancialSummaryCard
              label="Total income"
              value={formatUsd(data.total_income)}
              icon="income"
              tone="income"
            />
            <FinancialSummaryCard
              label="Total expenses"
              value={formatUsd(data.total_expenses)}
              icon="expense"
              tone="expense"
            />
          </div>
          <div
            className={`dashboard-analysis ${allTime ? "all-time-analysis" : ""}`}
          >
            {!data.total_transactions ? (
              <EmptyState
                icon="wallet"
                title={
                  allTime
                    ? "No transactions yet."
                    : `No transactions for ${monthLabel(data.month)}.`
                }
                description="Add a transaction to start tracking your finances."
                action={
                  <Link
                    className="button button-primary"
                    to="/transactions?new=1"
                  >
                    <Icon name="plus" />
                    Add transaction
                  </Link>
                }
              />
            ) : (
              <SpendingAnalysis data={data} />
            )}
            {!allTime && (
              <MonthlyComparison
                data={compared ?? undefined}
                month={month}
                compareTo={compareTo}
                missingMonths={missingMonths}
                pending={comparisonPending}
                error={comparisonError}
                onRetry={() => {
                  if (customComparison && comparison.isError)
                    void comparison.refetch();
                  else void baseContext.refetch();
                }}
              />
            )}
            {allTime &&
              data.month === "all" &&
              data.balance_series.length > 0 && (
                <section
                  className="dashboard-panel balance-history-panel"
                  aria-labelledby="balance-history-title"
                >
                  <div className="panel-heading">
                    <div>
                      <h2 id="balance-history-title">Balance over time</h2>
                      <p>
                        Cumulative income minus expenses across all recorded
                        dates.
                      </p>
                    </div>
                  </div>
                  <BalanceHistoryChart points={data.balance_series} />
                  <div className="balance-history-total">
                    <span>Balance across all recorded dates</span>
                    <strong
                      className={
                        data.balance.startsWith("-") ? "change-increase" : ""
                      }
                    >
                      {formatUsd(data.balance)}
                    </strong>
                  </div>
                </section>
              )}
          </div>
        </>
      )}
    </section>
  );
}
