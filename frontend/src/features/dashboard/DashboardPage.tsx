import { Link } from "react-router-dom";

import { EmptyState } from "../../components/feedback/EmptyState";

export function DashboardPage() {
  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p className="page-description">
            Your financial overview and spending analysis.
          </p>
        </div>
      </div>
      <EmptyState
        icon="wallet"
        title="Your financial overview starts here"
        description="Monthly summaries and spending by category are coming soon. You can already manage your income and expenses in Transactions."
        action={
          <Link className="button button-primary" to="/transactions">
            View transactions
          </Link>
        }
      />
    </section>
  );
}
