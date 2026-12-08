import type { Page, Route } from "@playwright/test";
import type { Comparison, Dashboard } from "../../src/api/analytics";

export async function openFilters(page: Page) {
  if (page.viewportSize()!.width < 768) {
    const sheet = page.getByRole("dialog", { name: "Filters", exact: true });
    if (!(await sheet.isVisible()))
      await page.getByRole("button", { name: "Filters", exact: true }).click();
    return sheet;
  }
  const trigger = page.getByRole("button", { name: "Filters", exact: true });
  if ((await trigger.getAttribute("aria-expanded")) !== "true")
    await trigger.click();
  return page.getByRole("form", { name: "Filter transactions" });
}

export async function closeFilters(page: Page) {
  if (
    await page.getByRole("dialog", { name: "Filters", exact: true }).isVisible()
  )
    await page.getByRole("button", { name: "Show transactions" }).click();
  else {
    const trigger = page.getByRole("button", { name: "Filters", exact: true });
    if ((await trigger.getAttribute("aria-expanded")) === "true")
      await trigger.click();
  }
}

export async function openSuggestions(page: Page) {
  if (page.viewportSize()!.width < 768)
    await page
      .getByRole("button", { name: "Suggested questions", exact: true })
      .click();
}

export async function openContext(page: Page) {
  if (page.viewportSize()!.width < 768)
    await page
      .getByRole("button", { name: "Financial context", exact: true })
      .click();
}

export async function closeAssistantSheet(page: Page) {
  const sheet = page.locator(".assistant-sheet");
  if (await sheet.isVisible())
    await sheet.getByRole("button", { name: "Close dialog" }).click();
}

export async function openTransactionActions(page: Page, description: string) {
  {
    const trigger = page.getByRole("button", {
      name: `Actions for ${description}`,
      exact: true,
    });
    if ((await trigger.getAttribute("aria-expanded")) !== "true")
      await trigger.click();
  }
}

import type {
  Transaction,
  TransactionInput,
  TransactionPage,
} from "../../src/api/types";

export const categories = {
  expense: [
    "Food",
    "Transport",
    "Housing",
    "Utilities",
    "Health",
    "Entertainment",
    "Shopping",
    "Education",
    "Other",
  ],
  income: ["Salary", "Other income"],
};

export function transaction(
  index: number,
  changes: Partial<Transaction> = {},
): Transaction {
  return {
    id: `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`,
    type: "expense",
    amount: "5.00",
    date: "2026-10-01",
    description: `Coffee ${index}`,
    category: "Food",
    source: "manual",
    created_at: "2026-10-01T12:00:00Z",
    updated_at: "2026-10-01T12:00:00Z",
    ...changes,
  };
}

export async function mockApi(page: Page, rows: Transaction[] = []) {
  const state = {
    rows: [...rows],
    requests: [] as {
      method: string;
      path: string;
      params: Record<string, string>;
      body?: TransactionInput;
    }[],
    saveStatus: 0,
    deleteFails: false,
    listFails: false,
    moreFails: false,
    categoriesFail: false,
    holdList: null as Promise<void> | null,
    aiUnavailable: true,
    aiMessage: null as string | null,
    aiDraft: {
      type: "expense",
      amount: "5.00" as string | null,
      category: "Food",
      description: "Coffee",
      date: "2026-12-02",
    },
    holdConfirm: null as Promise<void> | null,
    dashboards: {} as Record<string, Dashboard>,
    comparisons: {} as Record<string, Comparison>,
    analyticsFail: false,
    comparisonFail: false,
    holdDashboard: null as Promise<void> | null,
    summary: undefined as
      | Partial<
          Pick<
            TransactionPage,
            "total" | "total_pages" | "total_income" | "total_expenses"
          >
        >
      | undefined,
  };
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers":
      "Content-Type, Idempotency-Key, X-Timezone-Offset",
  };
  let nextId = 1000;
  const reply = (route: Route, body: unknown, status = 200) =>
    route.fulfill({
      status,
      contentType: "application/json",
      headers,
      body: JSON.stringify(body),
    });

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    const body = ["POST", "PATCH"].includes(method)
      ? (request.postDataJSON() as TransactionInput)
      : undefined;
    state.requests.push({
      method,
      path: url.pathname,
      params: Object.fromEntries(url.searchParams),
      body,
    });
    if (url.pathname.endsWith("/health"))
      return reply(route, { status: "ok", database: "ok" });
    if (url.pathname.endsWith("/dashboard")) {
      if (state.holdDashboard) await state.holdDashboard;
      if (state.analyticsFail)
        return reply(route, { message: "Analytics unavailable." }, 503);
      const month = url.searchParams.get("month")!;
      return reply(
        route,
        state.dashboards[month] ?? {
          month,
          total_income: "0.00",
          total_expenses: "0.00",
          balance: "0.00",
          total_transactions: 0,
          expense_transactions: 0,
          categories: [],
          balance_series: [],
          comparison: null,
        },
      );
    }
    if (url.pathname.endsWith("/analytics/comparison")) {
      if (state.comparisonFail)
        return reply(route, { message: "Comparison unavailable." }, 503);
      const month = url.searchParams.get("month")!,
        compareTo = url.searchParams.get("compare_to")!;
      return reply(
        route,
        state.comparisons[`${month}:${compareTo}`] ?? {
          month,
          compare_to: compareTo,
          current: "0.00",
          previous: "0.00",
          difference: "0.00",
          change_percent: "0.0",
          categories: [],
        },
      );
    }
    if (url.pathname.endsWith("/categories")) {
      return state.categoriesFail
        ? reply(route, { message: "Categories unavailable." }, 503)
        : reply(route, categories);
    }
    if (url.pathname.endsWith("/ai/parse")) {
      return state.aiUnavailable
        ? reply(
            route,
            {
              message:
                "AI is unavailable right now. You can still add transactions manually.",
            },
            503,
          )
        : reply(route, { draft: state.aiDraft, message: state.aiMessage });
    }
    if (method === "GET" && url.pathname.endsWith("/transactions")) {
      if (state.holdList) await state.holdList;
      if (
        state.listFails ||
        (state.moreFails && Number(url.searchParams.get("page")) > 1)
      )
        return reply(route, { message: "Please try again." }, 503);
      const filters = url.searchParams;
      const items = state.rows
        .filter(
          (item) =>
            (!filters.get("type") || item.type === filters.get("type")) &&
            (!filters.get("category") ||
              item.category === filters.get("category")) &&
            (!filters.get("date_from") ||
              item.date >= filters.get("date_from")!) &&
            (!filters.get("date_to") || item.date <= filters.get("date_to")!) &&
            (!filters.get("q") ||
              item.description
                .toLowerCase()
                .includes(filters.get("q")!.toLowerCase())),
        )
        .sort(
          (a, b) =>
            (filters.get("sort") === "asc" ? -1 : 1) *
            (b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
        );
      const limit = Number(filters.get("limit") || 50);
      const totalPages = Math.max(1, Math.ceil(items.length / limit));
      const currentPage = Math.min(
        Number(filters.get("page") || 1),
        totalPages,
      );
      const start = (currentPage - 1) * limit;
      const sum = (type: string) => {
        const cents = items
          .filter((item) => item.type === type)
          .reduce((total, item) => {
            const [whole, fraction = ""] = item.amount.split(".");
            return (
              total + BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
            );
          }, 0n);
        return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
      };
      return reply(route, {
        items: items.slice(start, start + limit),
        page: currentPage,
        limit,
        total: items.length,
        total_pages: totalPages,
        total_income: sum("income"),
        total_expenses: sum("expense"),
        ...state.summary,
      });
    }
    if (method === "GET" && /\/transactions\/[^/]+$/.test(url.pathname)) {
      const item = state.rows.find(
        (row) => row.id === url.pathname.split("/").pop(),
      );
      return item
        ? reply(route, item)
        : reply(
            route,
            {
              code: "transaction_not_found",
              message: "Transaction not found.",
            },
            404,
          );
    }
    if (method === "POST" || method === "PATCH") {
      if (url.pathname.endsWith("/ai/confirm") && state.holdConfirm)
        await state.holdConfirm;
      if (state.saveStatus)
        return reply(
          route,
          {
            message: "Could not save transaction.",
            fields:
              state.saveStatus === 422
                ? [{ field: "amount", message: "Amount rejected by server." }]
                : [],
          },
          state.saveStatus,
        );
      if (method === "POST") {
        const created = transaction(nextId++, {
          ...body,
          source: url.pathname.endsWith("/ai/confirm") ? "ai" : "manual",
        });
        state.rows.push(created);
        return reply(route, created, 201);
      }
      const id = url.pathname.split("/").pop();
      const item = state.rows.find((row) => row.id === id);
      if (!item)
        return reply(route, { message: "Transaction not found." }, 404);
      Object.assign(item, body);
      return reply(route, item);
    }
    if (method === "DELETE") {
      if (state.deleteFails)
        return reply(route, { message: "Could not delete transaction." }, 503);
      state.rows = state.rows.filter(
        (row) => row.id !== url.pathname.split("/").pop(),
      );
      return route.fulfill({ status: 204, headers });
    }
    return reply(route, { message: "Not found." }, 404);
  });
  return state;
}
