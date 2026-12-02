import type { ReactNode } from "react";

import { Icon } from "./Icon";
import type { IconName } from "./Icon";

interface FinancialCardProps {
  label: string;
  value: string;
  icon: IconName;
  tone?: "neutral" | "balance" | "income" | "expense";
  negative?: boolean;
  children?: ReactNode;
}

export function FinancialCard({
  label,
  value,
  icon,
  tone = "neutral",
  negative = false,
  children,
}: FinancialCardProps) {
  return (
    <article
      className={`financial-card financial-card-${tone}${tone === "balance" ? " balance-card" : ""}${negative ? " is-negative" : ""}`}
      aria-label={label}
    >
      <div className="financial-card-content">
        <span className="financial-card-icon">
          <Icon name={icon} />
        </span>
        <div className="financial-card-text">
          <h2>{label}</h2>
          <strong className="financial-value">{value}</strong>
        </div>
      </div>
      {children}
    </article>
  );
}
