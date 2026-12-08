import { NavLink } from "react-router-dom";

import { Icon } from "../ui/Icon";

export function BottomNavigation() {
  return (
    <nav className="navigation" aria-label="Main navigation">
      <NavLink to="/" end>
        <Icon name="dashboard" />
        <span>Dashboard</span>
      </NavLink>
      <NavLink to="/transactions">
        <Icon name="transactions" />
        <span>Transactions</span>
      </NavLink>
      <NavLink to="/assistant">
        <Icon name="assistant" />
        <span>Assistant</span>
      </NavLink>
    </nav>
  );
}
