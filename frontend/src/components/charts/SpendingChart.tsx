import type { CategorySpending } from "../../api/analytics";
import { formatUsd } from "../../lib/currency";
const colors = [
  "#126636",
  "#398554",
  "#6aa376",
  "#9cc8a0",
  "#b5d8bb",
  "#cee2d0",
  "#7d9383",
  "#a5afa8",
  "#d2d7d4",
];
export function SpendingChart({
  categories,
  total,
}: {
  categories: CategorySpending[];
  total: string;
}) {
  let offset = 0;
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
        {categories.map((item, index) => {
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
              stroke={colors[index % colors.length]}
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
        <strong>{formatUsd(total)}</strong>
        <span>Total expenses</span>
      </div>
    </div>
  );
}
