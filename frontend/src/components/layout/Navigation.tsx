import { NavLink } from "react-router-dom";

export function Navigation() {
  return (
    <nav className="navigation" aria-label="Main navigation">
      <NavLink to="/" end>Dashboard</NavLink>
      <NavLink to="/transactions">Transactions</NavLink>
      <NavLink to="/assistant">Assistant</NavLink>
    </nav>
  );
}
