import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider, Link } from "react-router-dom";
import { ErrorBoundary } from "@/components/feedback/error-boundary";
import { ChatProvider } from "@/features/assistant/hooks/chat-context";
import { DashboardPage } from "@/features/dashboard/page";
import { TransactionsPage } from "@/features/transactions/page";
import { AssistantPage } from "@/features/assistant/page";
import { RequestError } from "@/api/http";
import { AppLayout } from "@/components/layout/app-layout";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        count < 1 &&
        (!(error instanceof RequestError) || error.status === 0 || error.status >= 500),
      staleTime: 15_000,
      refetchOnWindowFocus: true,
    },
    mutations: { retry: false },
  },
});
const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: (
      <main className="page">
        <h1>Something went wrong</h1>
        <p>Your saved transactions are safe. Reload or return to Dashboard.</p>
        <Link to="/">Go to Dashboard</Link>
      </main>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "transactions", element: <TransactionsPage /> },
      { path: "assistant", element: <AssistantPage /> },
      {
        path: "*",
        element: (
          <div className="page">
            <h1>Page not found</h1>
            <a href="/">Go to Dashboard</a>
          </div>
        ),
      },
    ],
  },
]);
export function Application() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ChatProvider>
          <RouterProvider router={router} />
        </ChatProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
