import { expect, test } from "@playwright/test";
import { mockApi, transaction, openFilters, closeFilters } from "./api";

const dashboard = {
  month: "2026-10",
  total_income: "0.00",
  total_expenses: "275.00",
  balance: "-275.00",
  total_transactions: 55,
  expense_transactions: 55,
  balance_series: [],
  comparison: null,
  categories: [{ category: "Food", amount: "275.00", share_percent: "100.0" }],
};
const answer = {
  answer: "Period: October 2026. Food: $275.00 (100.0% of expenses).",
  period: "2026-10",
  status: "answered",
  answer_source: "template",
  data_used: {
    captured_at: "2026-10-24T12:00:00Z",
    intent: "category",
    category: "Food",
    dashboard,
    comparison: null,
    comparison_totals: null,
    facts: [],
  },
};
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "Content-Type, Idempotency-Key",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};

test("assistant request survives navigation and composer stays inside the viewport", async ({
  page,
}) => {
  await mockApi(page);
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("**/api/v1/assistant", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    requests++;
    expect(route.request().postDataJSON().period).toBe("all");
    await hold;
    await route.fulfill({ json: answer, headers });
  });
  await page.goto("/assistant");
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Food expenses?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("Analysing recorded transactions…"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  release();
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveText(answer.answer);
  expect(requests).toBe(1);
  await expect(
    page.getByText("Request interrupted. Please try again."),
  ).toHaveCount(0);
  const bounds = await page.locator(".assistant-composer").boundingBox();
  expect(bounds!.y).toBeGreaterThan(0);
  expect(bounds!.y + bounds!.height).toBeLessThan(
    page.viewportSize()!.height - (page.viewportSize()!.width < 768 ? 75 : 0),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBe(true);
});

test("dirty form requires discard confirmation and announces the selected date", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  let discard = false;
  page.on("dialog", (dialog) => (discard ? dialog.accept() : dialog.dismiss()));
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Add transaction" });
  await form.getByLabel("Amount (USD)").fill("12.34");
  await form.getByLabel("Description", { exact: true }).fill("Unsaved coffee");
  await expect(form.getByRole("button", { name: /^Date: / })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(form).toBeVisible();
  await expect(form.getByLabel("Description", { exact: true })).toHaveValue(
    "Unsaved coffee",
  );
  await page.goBack();
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(form).toBeVisible();
  discard = true;
  await form.getByRole("button", { name: "Close dialog" }).click();
  await expect(form).toHaveCount(0);
});

test("parsing cannot stack manual or delete dialogs", async ({ page }) => {
  await mockApi(page, [transaction(1)]);
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/ai/parse", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    await hold;
    await route.fulfill({
      headers,
      json: {
        draft: {
          type: "expense",
          amount: "5.00",
          category: "Food",
          date: "2026-10-24",
          description: "Coffee",
        },
        message: null,
      },
    });
  });
  await page.goto("/transactions");
  await page
    .getByRole("textbox", { name: "Add with AI", exact: true })
    .fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Add transaction", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", {
      name: "Actions for Coffee 1",
      exact: true,
    }),
  ).toBeDisabled();
  release();
  await expect(
    page.getByRole("dialog", { name: "Review AI transaction" }),
  ).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("filters, page and periods survive navigation and category links apply the month", async ({
  page,
}) => {
  const api = await mockApi(
    page,
    Array.from({ length: 55 }, (_, i) => transaction(i + 1)),
  );
  api.dashboards["2026-10"] = dashboard;
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  await page.goto("/transactions");
  await page
    .getByRole("textbox", { name: /Search transactions/ })
    .fill("Coffee");
  await expect(page.getByText("Showing 1–50 of 55 transactions")).toBeVisible();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    page.getByText("Showing 51–55 of 55 transactions"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: /Search transactions/ }),
  ).toHaveValue("Coffee");
  await expect(
    page.getByText("Showing 51–55 of 55 transactions"),
  ).toBeVisible();
  await openFilters(page);
  await page.getByRole("button", { name: "This month", exact: true }).click();
  await closeFilters(page);
  await expect(page.getByText("Showing 1–50 of 55 transactions")).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "All time", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await page
    .getByRole("link", { name: "View Food transactions for October 2026" })
    .click();
  await openFilters(page);
  await expect(
    page.getByRole("combobox", { name: "Category", exact: true }),
  ).toContainText("Food");
  await expect(
    page.getByRole("textbox", { name: /Search transactions/ }),
  ).toHaveValue("");
  await expect(
    page.getByRole("button", { name: /^Date range:/ }),
  ).toHaveAttribute("title", /Oct 0?1, 2026.*Oct 31, 2026/);
  await page.getByRole("button", { name: "Last month", exact: true }).click();
  await closeFilters(page);
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await openFilters(page);
  await expect(
    page.getByRole("button", { name: /^Date range:/ }),
  ).toHaveAttribute("title", /Sep 0?1, 2026.*Sep 30, 2026/);
});

test("slow and offline searches explain why previous results remain visible", async ({
  page,
  context,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  await page.goto("/transactions");
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  let release!: () => void;
  api.holdList = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page
    .getByRole("textbox", { name: /Search transactions/ })
    .fill("missing");
  await expect(page.getByText(/Previous results are shown/)).toBeVisible();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  api.holdList = null;
  release();
  await expect(
    page.getByRole("heading", { name: "No matching transactions" }),
  ).toBeVisible();
  await openFilters(page);
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await closeFilters(page);
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await context.setOffline(true);
  await page
    .getByRole("textbox", { name: /Search transactions/ })
    .fill("another");
  await expect(
    page.locator(".transactions-page").getByText(/You’re offline/),
  ).toBeVisible();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await context.setOffline(false);
  await expect(
    page.getByRole("heading", { name: "No matching transactions" }),
  ).toBeVisible();
});

test("retrying a lost creation response reuses the idempotency key", async ({
  page,
}) => {
  const api = await mockApi(page);
  const keys: string[] = [];
  await page.route("**/api/v1/transactions", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (route.request().method() !== "POST") return route.fallback();
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length === 1) {
      api.rows.push(transaction(1001, route.request().postDataJSON()));
      return route.abort("failed");
    }
    await route.fulfill({ status: 201, headers, json: api.rows[0] });
  });
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Add transaction" });
  await form.getByLabel("Amount (USD)").fill("5.00");
  await form.getByLabel("Description", { exact: true }).fill("Coffee");
  await form
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(form.getByRole("alert")).toContainText("Could not connect");
  await form
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(form).toHaveCount(0);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[0]).toBe(keys[1]);
  expect(api.rows).toHaveLength(1);
});
