import type { CSSProperties } from "react";

import type { Comparison } from "../../api/analytics";
import { formatUsd } from "../../lib/currency";
import { monthLabel } from "../../lib/months";

export function ComparisonChart({
  data,
  label = "Expenses",
}: {
  data: Comparison;
  label?: string;
}) {
  const max = Math.max(Number(data.previous), Number(data.current));
  const magnitude = 10 ** Math.floor(Math.log10(max || 1));
  const upper = Math.ceil((max || 1) / magnitude) * magnitude;
  const ticks = Array.from(
    { length: 5 },
    (_, index) => (upper * (4 - index)) / 4,
  );
  return (
    <div
      className="comparison-chart"
      role="img"
      aria-label={`${label}: ${monthLabel(data.compare_to)} ${formatUsd(data.previous)}, ${monthLabel(data.month)} ${formatUsd(data.current)}`}
    >
      <div className="comparison-scale" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick}>
            {new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: "USD",
              maximumFractionDigits: upper < 10 ? 2 : 0,
            }).format(tick)}
          </span>
        ))}
      </div>
      {[
        { month: data.compare_to, amount: data.previous },
        { month: data.month, amount: data.current },
      ].map((item, index) => (
        <div className="comparison-column" key={index}>
          <div className="comparison-bar-track">
            <div
              className={`comparison-bar ${index ? "is-current" : ""}`}
              style={
                {
                  "--bar-size": `${(Number(item.amount) / upper) * 100}%`,
                } as CSSProperties
              }
            >
              <strong>{formatUsd(item.amount)}</strong>
            </div>
          </div>
          <span>{monthLabel(item.month)}</span>
          <strong className="mobile-comparison-value" aria-hidden="true">
            {formatUsd(item.amount)}
          </strong>
        </div>
      ))}
    </div>
  );
}
