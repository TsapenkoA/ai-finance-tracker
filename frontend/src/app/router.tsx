import { createBrowserRouter, Link } from "react-router-dom";

import { AppLayout } from "../components/layout/AppLayout";
import { AssistantPage } from "../features/assistant/AssistantPage";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { TransactionsPage } from "../features/transactions/TransactionsPage";

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "transactions", element: <TransactionsPage /> },
      { path: "assistant", element: <AssistantPage /> },
      {
        path: "*",
        element: (
          <section className="empty-state">
            <h1>Page not found</h1>
            <Link to="/">Go to Dashboard</Link>
          </section>
        ),
      },
    ],
  },
]);
