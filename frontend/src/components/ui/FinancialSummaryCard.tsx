import { Fragment } from "react";
import type { CSSProperties, ReactNode } from "react";

import { Icon } from "./Icon";
import type { IconName } from "./Icon";

interface FinancialSummaryCardProps {
  label: string;
  value: string;
  icon: IconName;
  tone?: "neutral" | "balance" | "income" | "expense";
  negative?: boolean;
  children?: ReactNode;
}

export function FinancialSummaryCard({
  label,
  value,
  icon,
  tone = "neutral",
  negative = false,
  children,
}: FinancialSummaryCardProps) {
  return (
    <article
      className={`financial-card financial-card-${tone}${tone === "balance" ? " balance-card" : ""}${negative ? " is-negative" : ""}`}
      style={
        {
          "--financial-value-fit": `${180 / Math.max(1, value.length)}cqi`,
        } as CSSProperties
      }
      aria-label={label}
    >
      <div className="financial-card-content">
        <span className="financial-card-icon">
          <Icon name={icon} />
        </span>
        <div className="financial-card-text">
          <h2>{label}</h2>
          <strong className="financial-value" data-compact={value.length > 13}>
            {value.length > 13
              ? value.split(/(?<=,)/).map((part, index) => (
                  <Fragment key={index}>
                    {index > 0 && <wbr />}
                    {part}
                  </Fragment>
                ))
              : value}
          </strong>
        </div>
      </div>
      {children}
    </article>
  );
}
