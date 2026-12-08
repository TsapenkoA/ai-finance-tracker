import { expect, test } from "@playwright/test";
import type { Comparison, Dashboard } from "../../src/api/analytics";
import { mockApi, transaction, openTransactionActions } from "./api";

const comparison: Comparison = {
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
    {
      category: "Entertainment",
      current: "50.50",
      previous: "0.00",
      difference: "50.50",
      change_percent: "new",
    },
    {
      category: "Transport",
      current: "80.00",
      previous: "100.00",
      difference: "-20.00",
      change_percent: "-20.0",
    },
    {
      category: "Housing",
      current: "800.00",
      previous: "800.00",
      difference: "0.00",
      change_percent: "0.0",
    },
  ],
};
const dashboard: Dashboard = {
  month: "2026-10",
  total_income: "3000.00",
  total_expenses: "1350.50",
  balance: "1649.50",
  total_transactions: 5,
  expense_transactions: 4,
  categories: [
    { category: "Housing", amount: "800.00", share_percent: "59.2" },
    { category: "Food", amount: "420.00", share_percent: "31.1" },
    { category: "Transport", amount: "80.00", share_percent: "5.9" },
    { category: "Entertainment", amount: "50.50", share_percent: "3.7" },
  ],
  balance_series: [
    { date: "2026-10-01", balance: "2200.00" },
    { date: "2026-10-12", balance: "1780.00" },
    { date: "2026-10-15", balance: "1700.00" },
    { date: "2026-10-20", balance: "1649.50" },
  ],
  comparison,
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
});

test("renders reference totals, real chart points and responsive analysis", async ({
  page,
}, testInfo) => {
  const api = await mockApi(page);
  api.dashboards["2026-10"] = structuredClone(dashboard);
  if (testInfo.project.name === "desktop")
    await page.setViewportSize({ width: 1672, height: 941 });
  await page.goto("/");
  await expect(
    page.getByRole("article", { name: "Balance", exact: true }),
  ).toContainText("$1,649.50");
  await expect(
    page.getByRole("article", { name: "Total income", exact: true }),
  ).toContainText("$3,000.00");
  await expect(
    page.getByRole("article", { name: "Total expenses", exact: true }),
  ).toContainText("$1,350.50");
  await expect(
    page.getByText(
      testInfo.project.name === "mobile"
        ? "4 expenses"
        : "4 expense transactions",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.locator(".balance-chart path")).toHaveCount(1);
  await expect(page.locator(".balance-chart polygon")).toHaveCount(0);
  await expect(page.locator(".balance-chart > title")).toContainText(
    "Oct 01, 2026: $2,200.00",
  );
  await expect(page.locator(".balance-chart > title")).toContainText(
    "Oct 20, 2026: $1,649.50",
  );
  await expect(page.locator(".spending-donut circle")).toHaveCount(4);
  const categoryStrokes = await page
    .locator(".spending-donut circle")
    .evaluateAll((circles) =>
      circles.map((circle) => circle.getAttribute("stroke")),
    );
  expect(new Set(categoryStrokes).size).toBe(4);
  for (const row of await page.locator(".spending-category").all()) {
    const category = await row.locator(".spending-name").innerText();
    const stroke = await page
      .locator(`.spending-donut circle[data-category="${category.trim()}"]`)
      .getAttribute("stroke");
    const barColor = await row
      .locator(".spending-track span")
      .evaluate((element) => element.style.backgroundColor);
    expect(
      await page.evaluate((color) => {
        const element = document.createElement("span");
        element.style.color = color!;
        return element.style.color;
      }, stroke),
    ).toBe(barColor);
  }
  await expect(page.locator(".spending-category").first()).toContainText(
    "59.2%",
  );
  await expect(page.locator(".change-badge")).toHaveText("+$150.50 (+12.5%)");
  await expect(page.locator(".dashboard-insight")).toContainText(
    "Food and Entertainment",
  );
  await expect(
    page.getByRole("button", { name: "Compare with: September 2026" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("dashboard.png"),
    fullPage: true,
  });
});

test("switches comparison, validates the month picker and hides comparison for all time", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.dashboards["2026-10"] = structuredClone(dashboard);
  api.dashboards.all = {
    ...dashboard,
    month: "all",
    comparison: null,
    total_expenses: "2550.50",
    balance: "449.50",
    balance_series: [
      { date: "2026-09-01", balance: "-800.00" },
      { date: "2026-10-01", balance: "1900.00" },
      { date: "2026-10-20", balance: "449.50" },
    ],
  };
  api.comparisons["2026-10:2026-08"] = {
    ...comparison,
    compare_to: "2026-08",
    previous: "800.00",
    difference: "550.50",
    change_percent: "68.8",
  };
  await page.goto("/");
  await page
    .getByRole("button", { name: "Selected month: October 2026" })
    .click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Selected month: October 2026" }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Compare with: September 2026" })
    .click();
  const picker = page.getByRole("group", { name: "Compare with month picker" });
  await picker.getByLabel("Compare with year").fill("0");
  await expect(
    picker.getByRole("button", { name: "Aug", exact: true }),
  ).toBeDisabled();
  await picker.getByLabel("Compare with year").fill("2026");
  api.comparisonFail = true;
  await picker.getByRole("button", { name: "Aug", exact: true }).click();
  await expect(page.getByText(/Could not load comparison/)).toBeVisible();
  api.comparisonFail = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".change-badge")).toContainText("+$550.50");
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await expect(
    page.getByRole("article", { name: "Balance", exact: true }),
  ).toContainText("$449.50");
  await expect(page.locator(".comparison-panel")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Balance over time", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".balance-history-chart circle")).toHaveCount(3);
  await expect(
    page.locator(".balance-history-chart circle").first(),
  ).toHaveAttribute("data-balance", "-800.00");
  await expect(
    page.locator(".balance-history-chart circle").last(),
  ).toHaveAttribute("data-balance", "449.50");
  await expect(
    page.getByRole("button", { name: /^Compare with:/ }),
  ).toHaveCount(0);
  expect(
    api.requests.some(
      (request) =>
        request.params.month === "all" && request.path.endsWith("/dashboard"),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await expect(page.locator(".balance-history-panel")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Selected month: October 2026" })
    .click();
  await page
    .getByRole("group", { name: "Selected month month picker" })
    .getByRole("button", { name: "Jan", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Compare with: December 2025" }),
  ).toBeVisible();
});

test("loads, retries errors and opens transaction creation from the empty state", async ({
  page,
}) => {
  const api = await mockApi(page);
  let release!: () => void;
  api.holdDashboard = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.analyticsFail = true;
  await page.goto("/");
  await expect(
    page.getByText("Loading your financial overview…", { exact: true }),
  ).toBeVisible();
  release();
  await expect(page.getByText(/Could not load Dashboard/)).toBeVisible();
  api.analyticsFail = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await page
    .getByRole("link", { name: "Add transaction", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Add transaction", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("shows income-only periods without invented sectors and negative balances in red", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.dashboards["2026-10"] = {
    ...dashboard,
    total_income: "5.00",
    total_expenses: "0.00",
    balance: "5.00",
    total_transactions: 1,
    expense_transactions: 0,
    categories: [],
    balance_series: [{ date: "2026-10-01", balance: "5.00" }],
    comparison: {
      ...comparison,
      current: "0.00",
      previous: "0.00",
      difference: "0.00",
      change_percent: "0.0",
      categories: [],
    },
  };
  await page.goto("/");
  await expect(
    page.getByText("No expenses in this month.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".spending-donut circle")).toHaveCount(0);
  await expect(page.locator(".balance-chart")).toHaveCount(0);
  await expect(page.locator(".balance-chart path")).toHaveCount(0);
  api.dashboards["2026-10"] = { ...dashboard, balance: "-20.01" };
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await expect(page.locator(".balance-card")).toHaveClass(/is-negative/);
  await expect(page.locator(".balance-card strong")).toHaveText("-$20.01");
});

test("transaction changes refresh cached dashboard totals", async ({
  page,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  api.dashboards["2026-10"] = structuredClone(dashboard);
  await page.goto("/");
  await expect(page.locator(".balance-card strong")).toHaveText("$1,649.50");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Transactions", exact: true })
    .click();
  await openTransactionActions(page, "Coffee 1");
  await page
    .getByRole("button", { name: "Edit Coffee 1", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (USD)").fill("10.00");
  api.dashboards["2026-10"] = { ...dashboard, balance: "1644.50" };
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Dashboard", exact: true })
    .click();
  await expect(page.locator(".balance-card strong")).toHaveText("$1,644.50");
  const saved = api.requests.findIndex((request) => request.method === "PATCH");
  expect(saved).toBeGreaterThanOrEqual(0);
  expect(
    api.requests
      .slice(saved + 1)
      .some((request) => request.path.endsWith("/dashboard")),
  ).toBe(true);
});

test("empty month explains the selected period when other records exist", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.dashboards.all = { ...dashboard, month: "all", comparison: null };
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "No transactions for October 2026.",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "No transactions yet. Add your first one.",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByText("No balance history for this period.", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Add a transaction to start tracking your finances.", {
      exact: true,
    }),
  ).toBeVisible();
});

test("monthly comparison explains missing periods and disappears entirely for all time", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.dashboards.all = { ...dashboard, month: "all", comparison: null };
  await page.goto("/");
  const panel = page.getByRole("region", {
    name: "Monthly comparison",
    exact: true,
  });
  await expect(
    panel.getByText("No transactions recorded for October 2026.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Spending analysis", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Monthly comparison", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".comparison-panel")).toHaveCount(0);
});

test("zero spending is distinguished from a missing comparison month", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.dashboards["2026-10"] = {
    ...dashboard,
    comparison: {
      ...comparison,
      previous: "0.00",
      difference: "1350.50",
      change_percent: "new",
    },
  };
  await page.goto("/");
  await expect(page.locator(".comparison-empty")).toContainText(
    "No transactions recorded for September 2026.",
  );
  api.dashboards["2026-09"] = {
    ...dashboard,
    month: "2026-09",
    total_income: "1000.00",
    total_expenses: "0.00",
    balance: "1000.00",
    total_transactions: 1,
    expense_transactions: 0,
    categories: [],
    comparison: null,
    balance_series: [{ date: "2026-09-01", balance: "1000.00" }],
  };
  await page.reload();
  await expect(page.locator(".change-badge")).toContainText("(new)");
  await expect(page.locator(".comparison-empty")).toHaveCount(0);
});

test("hides trends with too few points or no balance variation", async ({
  page,
}) => {
  const api = await mockApi(page);
  for (const series of [
    dashboard.balance_series.slice(0, 2),
    dashboard.balance_series.map((point) => ({ ...point, balance: "5.00" })),
  ]) {
    api.dashboards["2026-10"] = { ...dashboard, balance_series: series };
    await page.goto("/");
    await expect(page.locator(".balance-card strong")).toBeVisible();
    await expect(page.locator(".balance-chart")).toHaveCount(0);
    await page.goto("about:blank");
  }
});
