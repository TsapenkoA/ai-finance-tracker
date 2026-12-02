import type { BalancePoint } from "../../api/analytics";
import { formatUsd } from "../../lib/currency";
import { formatShortDate } from "../../lib/dates";

interface ChartPoint {
  x: number;
  y: number;
}

function trendPath(points: ChartPoint[]): string {
  const intervals = points
    .slice(1)
    .map((point, index) => point.x - points[index].x);
  const slopes = points
    .slice(1)
    .map((point, index) => (point.y - points[index].y) / intervals[index]);
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0];
    if (index === points.length - 1) return slopes[index - 1];
    const before = slopes[index - 1],
      after = slopes[index];
    if (before * after <= 0) return 0;
    const left = 2 * intervals[index] + intervals[index - 1];
    const right = intervals[index] + 2 * intervals[index - 1];
    return (left + right) / (left / before + right / after);
  });
  return points.slice(1).reduce((path, point, index) => {
    const previous = points[index],
      step = intervals[index] / 3;
    return `${path} C ${previous.x + step},${previous.y + tangents[index] * step} ${point.x - step},${point.y - tangents[index + 1] * step} ${point.x},${point.y}`;
  }, `M ${points[0].x},${points[0].y}`);
}

export function BalanceChart({ points }: { points: BalancePoint[] }) {
  if (points.length < 3) return null;
  const values = points.map((point) => Number(point.balance));
  const min = Math.min(...values),
    max = Math.max(...values);
  if (max === min) return null;
  const first = Date.parse(`${points[0].date}T00:00:00Z`);
  const span = Date.parse(`${points.at(-1)!.date}T00:00:00Z`) - first;
  const coordinates = points.map((point, index) => ({
    x: span
      ? 2 + ((Date.parse(`${point.date}T00:00:00Z`) - first) / span) * 396
      : 200,
    y: 48 - ((values[index] - min) / (max - min)) * 40,
  }));
  return (
    <svg
      className="balance-chart"
      viewBox="0 0 400 56"
      preserveAspectRatio="none"
      role="img"
      aria-label="Cumulative balance on transaction dates"
    >
      <title>
        {points
          .map(
            (point) =>
              `${formatShortDate(point.date)}: ${formatUsd(point.balance)}`,
          )
          .join("; ")}
      </title>
      <path
        d={trendPath(coordinates)}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
