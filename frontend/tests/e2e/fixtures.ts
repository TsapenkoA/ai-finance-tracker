import type { Page } from "@playwright/test";
import type {
  AssistantResponse,
  Dashboard,
  Transaction,
  TransactionInput,
} from "../../src/api/contracts";

export const categoryData = {
  expense: [
    "Food",
    "Housing",
    "Transport",
    "Utilities",
    "Health",
    "Entertainment",
    "Shopping",
    "Education",
    "Other",
  ],
  income: ["Salary", "Other income"],
};
export const row = (index = 1, patch: Partial<Transaction> = {}): Transaction => ({
  id: `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`,
  type: "expense",
  amount: "5.00",
  date: "2026-10-24",
  description: `Coffee ${index}`,
  category: "Food",
  source: "manual",
  version: 1,
  created_at: "2026-10-24T10:00:00Z",
  updated_at: "2026-10-24T10:00:00Z",
  ...patch,
});
export const overview: Dashboard = {
  month: "2026-10",
  total_income: "3000.00",
  total_expenses: "1350.50",
  balance: "1649.50",
  total_transactions: 5,
  expense_transactions: 4,
  balance_series: [],
  categories: [
    { category: "Housing", amount: "800.00", share_percent: "59.2" },
    { category: "Food", amount: "420.00", share_percent: "31.1" },
    { category: "Transport", amount: "80.00", share_percent: "5.9" },
    { category: "Entertainment", amount: "50.50", share_percent: "3.7" },
  ],
  comparison: {
    month: "2026-10",
    compare_to: "2026-09",
    current: "1350.50",
    previous: "1200.00",
    difference: "150.50",
    change_percent: "12.5",
    categories: [
      {
        category: "Food",
        current: "420.00",
        previous: "300.00",
        difference: "120.00",
        change_percent: "40.0",
      },
    ],
  },
};
export const answer: AssistantResponse = {
  answer: "In October 2026, Housing was your largest expense: $800.00 (59.2%).",
  period: "2026-10",
  status: "answered",
  answer_source: "gemini",
  data_used: {
    captured_at: "2026-12-09T12:00:00Z",
    tools: [
      {
        name: "top_categories",
        arguments: { period: "2026-10", limit: 3 },
        result: {
          period: "2026-10",
          total_income: "3000.00",
          total_expenses: "1350.50",
          balance: "1649.50",
          total_transactions: 5,
          expense_transactions: 4,
          categories: overview.categories.slice(0, 3),
          formatted_values: ["$800.00", "59.2%"],
        },
      },
    ],
  },
};
export async function mockApi(page: Page, initial = [row()]) {
  const state = {
    rows: [...initial],
    receipts: new Map<string, Transaction>(),
    saveStatus: 0,
    lostCreate: false,
    conflict: false,
    aiFails: false,
    aiInvalid: false,
    delay: 0,
    posts: [] as TransactionInput[],
    asks: 0,
  };
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/v1", "");
    const method = request.method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/calendar") return json({ today: "2026-10-25", currency: "USD" });
    if (path === "/categories") return json(categoryData);
    if (path === "/dashboard")
      return json({
        ...overview,
        month: url.searchParams.get("month"),
        comparison: url.searchParams.get("month") === "all" ? null : overview.comparison,
      });
    if (path === "/assistant") {
      state.asks++;
      if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay));
      if (state.aiInvalid)
        return json({
          ...answer,
          status: "ai_invalid_response",
          answer: "AI returned an invalid response. Please try again.",
        });
      return json(
        state.aiFails
          ? {
              ...answer,
              status: "ai_unavailable",
              answer: "AI is unavailable right now. Please try again.",
            }
          : answer,
      );
    }
    if (path === "/ai/parse") {
      if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay));
      return json({
        draft: {
          type: "expense",
          amount: "5.00",
          description: "Coffee",
          category: "Food",
          date: "2026-10-25",
        },
        message: null,
      });
    }
    if (path.startsWith("/transaction-creations/")) {
      const item = state.receipts.get(path.split("/").at(-1)!);
      return json({ status: item ? "saved" : "not_saved", transaction: item || null });
    }
    if ((path === "/transactions" || path === "/ai/confirm") && method === "POST") {
      const body = request.postDataJSON() as TransactionInput;
      state.posts.push(body);
      if (state.saveStatus)
        return json({ code: "database_error", message: "Please try again." }, state.saveStatus);
      const key = request.headers()["idempotency-key"];
      const saved =
        state.receipts.get(key) ||
        row(state.rows.length + 100, {
          ...body,
          amount: String(body.amount),
          date: body.date || "2026-10-25",
          category: body.category || "Other",
          source: path === "/ai/confirm" ? "ai" : "manual",
        });
      if (!state.receipts.has(key)) state.rows.unshift(saved);
      state.receipts.set(key, saved);
      if (state.lostCreate) {
        state.lostCreate = false;
        return route.abort("failed");
      }
      return json(saved, 201);
    }
    if (path === "/transactions") {
      let rows = state.rows.filter(
        (item) =>
          (!url.searchParams.get("q") ||
            item.description.toLowerCase().includes(url.searchParams.get("q")!.toLowerCase())) &&
          (!url.searchParams.get("category") ||
            item.category === url.searchParams.get("category")) &&
          (!url.searchParams.get("type") || item.type === url.searchParams.get("type")),
      );
      rows = url.searchParams.get("sort") === "asc" ? [...rows].reverse() : rows;
      const cursor = Number(url.searchParams.get("cursor") || 0);
      return json({
        items: rows.slice(cursor, cursor + 50),
        next_cursor: cursor + 50 < rows.length ? String(cursor + 50) : null,
        total: rows.length,
        total_income: "0.00",
        total_expenses: (rows.length * 5).toFixed(2),
      });
    }
    if (path.startsWith("/transactions/")) {
      const id = path.split("/").at(-1);
      const item = state.rows.find((row) => row.id === id);
      if (!item) return json({ message: "Transaction not found." }, 404);
      if (method === "GET") return json(item);
      if (state.conflict) {
        state.conflict = false;
        Object.assign(item, { version: item.version + 1, description: "Changed elsewhere" });
        return json(
          { code: "transaction_conflict", message: "This transaction has changed." },
          409,
        );
      }
      if (method === "PATCH") {
        Object.assign(item, request.postDataJSON(), { version: item.version + 1 });
        return json(item);
      }
      state.rows = state.rows.filter((row) => row.id !== id);
      return route.fulfill({ status: 204 });
    }
    return json({ message: "Not found" }, 404);
  });
  return state;
}
