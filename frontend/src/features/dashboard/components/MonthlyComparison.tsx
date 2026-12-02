import type { Comparison } from "../../../api/analytics";
import { errorMessage } from "../../../api/client";
import { ComparisonChart } from "../../../components/charts/ComparisonChart";
import { ErrorState } from "../../../components/feedback/ErrorState";
import { LoadingState } from "../../../components/feedback/LoadingState";
import { Icon } from "../../../components/ui/Icon";
import { formatUsd } from "../../../lib/currency";
import { monthLabel } from "../../../lib/months";

function signedUsd(amount: string) {
  return `${amount.startsWith("-") || amount === "0.00" ? "" : "+"}${formatUsd(amount)}`;
}
function changeLabel(value: string) {
  return value === "new"
    ? "new"
    : `${!value.startsWith("-") && value !== "0.0" ? "+" : ""}${value}%`;
}
function changeClass(value: string) {
  return value === "0.00"
    ? "change-neutral"
    : value.startsWith("-")
      ? "change-decrease"
      : "change-increase";
}

interface MonthlyComparisonProps {
  data?: Comparison;
  month: string;
  compareTo: string;
  missingMonths: string[];
  pending: boolean;
  error?: unknown;
  onRetry: () => void;
}

export function MonthlyComparison({
  data,
  month,
  compareTo,
  missingMonths,
  pending,
  error,
  onRetry,
}: MonthlyComparisonProps) {
  if (pending || error || missingMonths.length || !data) {
    return (
      <section
        className="dashboard-panel comparison-panel"
        aria-labelledby="comparison-title"
      >
        <div className="panel-heading">
          <div>
            <h2 id="comparison-title">Monthly comparison</h2>
            <p>
              {monthLabel(month)} vs. {monthLabel(compareTo)}.
            </p>
          </div>
        </div>
        {pending ? (
          <LoadingState message="Loading monthly comparison…" />
        ) : error ? (
          <ErrorState
            message={`Could not load comparison. ${errorMessage(error)}`}
            pending={false}
            onRetry={onRetry}
          />
        ) : (
          <div className="comparison-empty" role="status">
            <Icon name="calendarRange" />
            <p>
              {missingMonths.length
                ? `No transactions recorded for ${missingMonths.map(monthLabel).join(" or ")}.`
                : "No comparison data available for these months."}
            </p>
            <span>
              Add transactions for both months or choose another comparison
              period.
            </span>
          </div>
        )}
      </section>
    );
  }
  const changes = data.categories.filter(
    (item) => item.current !== "0.00" || item.previous !== "0.00",
  );
  const increases = changes
    .filter(
      (item) => !item.difference.startsWith("-") && item.difference !== "0.00",
    )
    .slice(0, 2);
  const direction = data.difference.startsWith("-") ? "decreased" : "increased";
  const insight =
    data.difference === "0.00"
      ? `Your expenses were unchanged at ${formatUsd(data.current)} in ${monthLabel(data.month)} compared with ${monthLabel(data.compare_to)}.`
      : `Your expenses ${direction} by ${formatUsd(data.difference.replace(/^-/, ""))} (${changeLabel(data.change_percent)}) in ${monthLabel(data.month)} compared with ${monthLabel(data.compare_to)}.${direction === "increased" && increases.length ? ` Spending rose in ${increases.map((item) => item.category).join(" and ")}.` : ""}`;
  return (
    <section
      className="dashboard-panel comparison-panel"
      aria-labelledby="comparison-title"
    >
      <div className="panel-heading">
        <div>
          <h2 id="comparison-title">Monthly comparison</h2>
          <p>
            Expenses change: {monthLabel(data.month)} vs.{" "}
            {monthLabel(data.compare_to)}.
          </p>
        </div>
        <strong className={`change-badge ${changeClass(data.difference)}`}>
          {signedUsd(data.difference)}{" "}
          <span>({changeLabel(data.change_percent)})</span>
        </strong>
      </div>
      <div className="comparison-content">
        <ComparisonChart data={data} />
        <div className="category-changes">
          <h3>Key changes by category</h3>
          {!!changes.length && (
            <div className="category-change-head" aria-hidden="true">
              <span>Category</span>
              <span>{monthLabel(data.compare_to)}</span>
              <span>{monthLabel(data.month)}</span>
              <span>Change</span>
            </div>
          )}
          {!changes.length && <p>No expense changes for these periods.</p>}
          {changes.map((item) => (
            <div className="category-change" key={item.category}>
              <span>{item.category}</span>
              <span
                className="category-month-amount"
                data-period={monthLabel(data.compare_to)}
              >
                {formatUsd(item.previous)}
              </span>
              <span
                className="category-month-amount"
                data-period={monthLabel(data.month)}
              >
                {formatUsd(item.current)}
              </span>
              <strong className={changeClass(item.difference)}>
                {signedUsd(item.difference)}{" "}
                <span>({changeLabel(item.change_percent)})</span>
              </strong>
            </div>
          ))}
        </div>
      </div>
      <div className="dashboard-insight">
        <Icon name="assistant" />
        <div>
          <h3>Insight</h3>
          <p>{insight}</p>
        </div>
      </div>
    </section>
  );
}
