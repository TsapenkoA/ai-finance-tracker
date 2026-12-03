import type { CategorySpending } from "../../api/analytics";
import { formatUsd } from "../../lib/currency";
import { categoryColor } from "../../lib/categoryColors";
export function SpendingChart({
  categories,
  total,
}: {
  categories: CategorySpending[];
  total: string;
}) {
  let offset = 0;
  const amount = formatUsd(total);
  return (
    <div className="spending-donut">
      <svg
        viewBox="0 0 200 200"
        role="img"
        aria-label={`Spending by category, total ${formatUsd(total)}`}
      >
        <title>
          {categories
            .map(
              (item) =>
                `${item.category}: ${formatUsd(item.amount)} (${item.share_percent}%)`,
            )
            .join("; ")}
        </title>
        {categories.map((item) => {
          const share = (Number(item.amount) / Number(total)) * 100;
          const start = offset;
          offset += share;
          return (
            <circle
              key={item.category}
              cx="100"
              cy="100"
              r="82"
              pathLength="100"
              fill="none"
              stroke={categoryColor(item.category)}
              data-category={item.category}
              strokeWidth="27"
              strokeDasharray={`${share} ${100 - share}`}
              strokeDashoffset={-start}
              transform="rotate(-90 100 100)"
            >
              <title>
                {item.category}: {item.share_percent}%
              </title>
            </circle>
          );
        })}
      </svg>
      <div>
        <strong
          style={{
            fontSize: `clamp(11px, ${100 / Math.max(9, amount.length)}cqi, 24px)`,
          }}
        >
          {amount}
        </strong>
        <span>Total expenses</span>
      </div>
    </div>
  );
}
