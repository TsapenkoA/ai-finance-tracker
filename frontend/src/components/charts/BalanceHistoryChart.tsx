import type { BalancePoint } from "../../api/analytics";
import { formatUsd } from "../../lib/currency";
import { formatShortDate } from "../../lib/dates";

export function BalanceHistoryChart({ points }: { points: BalancePoint[] }) {
  if (!points.length) return null;
  const values = points.map((point) => Number(point.balance));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const padding = (max - min || 1) * 0.1;
  const lower = min - (min < 0 ? padding : 0);
  const upper = max + padding;
  const range = upper - lower;
  const ticks = Array.from({ length: 5 }, (_, i) => upper - (range * i) / 4);
  const first = Date.parse(`${points[0].date}T00:00:00Z`);
  const span = Date.parse(`${points.at(-1)!.date}T00:00:00Z`) - first;
  const coordinates = points.map((point, index) => ({
    x: span
      ? 4 + ((Date.parse(`${point.date}T00:00:00Z`) - first) / span) * 592
      : 300,
    y: 8 + ((upper - values[index]) / range) * 204,
  }));
  const dates = [
    ...new Set([
      points[0].date,
      new Date(first + span / 2).toISOString().slice(0, 10),
      points.at(-1)!.date,
    ]),
  ];
  return (
    <div className="balance-history-chart">
      <div className="balance-history-scale" aria-hidden="true">
        {ticks.map((tick, index) => (
          <span key={index}>
            {new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: "USD",
              notation: "compact",
              maximumFractionDigits: 1,
            }).format(tick)}
          </span>
        ))}
      </div>
      <div className="balance-history-plot">
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          role="img"
          aria-label="Cumulative balance over all time"
        >
          <title>
            {points
              .map(
                (point) =>
                  `${formatShortDate(point.date)}: ${formatUsd(point.balance)}`,
              )
              .join("; ")}
          </title>
          {ticks.map((_, index) => (
            <line
              key={index}
              x1="0"
              x2="600"
              y1={8 + index * 51}
              y2={8 + index * 51}
              stroke="var(--theme-border, #e9ebef)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {coordinates.length > 1 && (
            <polyline
              points={coordinates
                .map((point) => `${point.x},${point.y}`)
                .join(" ")}
              fill="none"
              stroke="var(--theme-chart, #24804a)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {coordinates.map((point, index) => (
            <circle
              key={points[index].date}
              cx={point.x}
              cy={point.y}
              r="2.5"
              fill="var(--theme-chart, #24804a)"
              data-date={points[index].date}
              data-balance={points[index].balance}
            >
              <title>
                {formatShortDate(points[index].date)}:{" "}
                {formatUsd(points[index].balance)}
              </title>
            </circle>
          ))}
        </svg>
        <div className="balance-history-dates">
          {dates.map((value) => (
            <span key={value}>{formatShortDate(value)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
