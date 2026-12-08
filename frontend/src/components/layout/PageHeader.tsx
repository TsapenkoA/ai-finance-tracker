import type { ReactNode } from "react";
import { Icon } from "../ui/Icon";
import type { IconName } from "../ui/Icon";

export function PageHeader({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon?: IconName;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div className={icon ? "page-title-with-icon" : undefined}>
        {icon && (
          <span className="page-icon">
            <Icon name={icon} />
          </span>
        )}
        <div className="page-title">
          <h1>{title}</h1>
          <p className="page-description">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}
