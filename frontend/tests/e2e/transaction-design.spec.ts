import { expect, test } from "@playwright/test";

import {
  mockApi,
  transaction,
  openFilters,
  closeFilters,
  openTransactionActions,
} from "./api";

test("keeps all transaction details and actions visible on narrow screens", async ({
  page,
}) => {
  await mockApi(page, [
    transaction(1),
    transaction(2, {
      description: "Longdescription".repeat(15),
      amount: "999999999999.99",
      category: "Entertainment",
    }),
  ]);
  await page.goto("/transactions");
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".transaction-row")).toHaveCount(2);
    expect(
      await page
        .locator(".transactions-table-wrap")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page.locator(".transaction-row").evaluateAll((rows) =>
        rows.every((row) =>
          [...row.querySelectorAll("td")].every((cell) => {
            const bounds = cell.getBoundingClientRect();
            const parent = row.getBoundingClientRect();
            return (
              bounds.left >= parent.left && bounds.right <= parent.right + 1
            );
          }),
        ),
      ),
    ).toBe(true);
    await openTransactionActions(page, "Coffee 1");
    await expect(
      page.getByRole("button", { name: "Edit Coffee 1", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Delete Coffee 1", exact: true }),
    ).toBeVisible();
  }
  await openTransactionActions(page, "Coffee 1");
  await page
    .getByRole("button", { name: "Edit Coffee 1", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Edit transaction" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
});

test("renders the five-column Transactions layout", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name === "desktop")
    await page.setViewportSize({ width: 1672, height: 941 });
  const rows = [
    transaction(9, {
      description: "Coffee",
      amount: "5.00",
      date: "2026-10-24",
    }),
    transaction(8, {
      description: "Groceries",
      amount: "65.00",
      date: "2026-10-24",
    }),
    transaction(7, {
      description: "Uber",
      category: "Transport",
      amount: "24.50",
      date: "2026-10-23",
    }),
    transaction(6, {
      description: "Streaming subscription",
      category: "Entertainment",
      amount: "12.99",
      date: "2026-10-20",
    }),
    transaction(5, {
      description: "Doctor appointment",
      category: "Health",
      amount: "80.00",
      date: "2026-10-15",
    }),
    transaction(4, {
      description: "New headphones",
      category: "Shopping",
      amount: "129.90",
      date: "2026-10-10",
    }),
    transaction(3, {
      description: "Electricity bill",
      category: "Utilities",
      amount: "120.00",
      date: "2026-10-05",
    }),
    transaction(2, {
      description: "Rent",
      category: "Housing",
      amount: "800.00",
      date: "2026-10-01",
    }),
    transaction(1, {
      description: "Monthly salary",
      type: "income",
      category: "Salary",
      amount: "3000.00",
      date: "2026-10-01",
    }),
  ];
  const api = await mockApi(page, rows);
  api.summary = {
    total: 156,
    total_pages: 4,
    total_income: "5400.00",
    total_expenses: "3750.50",
  };
  await page.goto("/transactions");
  await expect(page.getByRole("link", { name: "FinTrack home" })).toBeVisible();
  const filters = await openFilters(page);
  await filters.getByRole("button", { name: /^Date range/ }).click();
  await filters.getByLabel("From", { exact: true }).fill("2026-10-01");
  await filters.getByLabel("To", { exact: true }).fill("2026-10-31");
  await filters.getByRole("button", { name: "Apply dates" }).click();
  await closeFilters(page);
  await expect(page.locator(".transaction-row")).toHaveCount(9);
  await expect(page.locator(".cell-date time").first()).toHaveText(
    "Oct 24, 2026",
  );
  await expect(page.locator(".cell-description svg")).toHaveCount(0);
  await expect(page.locator(".category-pill svg")).toHaveCount(9);
  await expect(page.getByText("$5,400.00", { exact: true })).toBeVisible();
  await expect(page.getByText("$3,750.50", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Showing 1–50 of 156 transactions"),
  ).toBeVisible();
  await page
    .getByRole("heading", { name: "Transactions", exact: true })
    .click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("columnheader", { name: "Status", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("columnheader", {
      name: "Actions",
      exact: true,
      includeHidden: true,
    }),
  ).toHaveCount(1);
  await expect(page.locator(".date-group")).toHaveCount(0);
  await expect(page.getByRole("columnheader")).toHaveText([
    "Description",
    "Category",
    "Amount",
    "Date",
    "Actions",
  ]);
  await expect(page.locator(".cell-date svg")).toHaveCount(9);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(
    page.locator("tbody").first().locator(".transaction-row"),
  ).toHaveCount(9);
  await expect(page.locator("select")).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("transactions-reference.png"),
    fullPage: true,
  });
});

test("search shortcut, sorting and AI availability message work", async ({
  page,
}) => {
  const api = await mockApi(
    page,
    Array.from({ length: 70 }, (_, index) => transaction(index + 1)),
  );
  await page.goto("/transactions");
  await expect(page.locator(".transaction-row")).toHaveCount(50);
  await page.keyboard.press("ControlOrMeta+k");
  const search = page.getByRole("textbox", { name: "Search transactions" });
  await expect(search).toBeFocused();
  await search.fill("Coffee 1");
  await expect(page.locator(".transaction-row")).toHaveCount(11);
  await expect(page.getByText("Showing 1–11 of 11 transactions")).toBeVisible();
  await openFilters(page);
  await page.getByRole("button", { name: /^Sort by date/ }).click();
  await closeFilters(page);
  await expect(
    page.locator(".transaction-row").first().locator(".description-content"),
  ).toHaveText("Coffee 1");
  expect(
    api.requests.filter((request) => request.params.q).at(-1)?.params,
  ).toMatchObject({ q: "Coffee 1", sort: "asc", page: "1" });
  const aiInput = page.getByPlaceholder("Bought coffee for $5");
  await aiInput.focus();
  await expect(
    page.getByRole("button", { name: "Add with AI", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Parse", exact: true }),
  ).toBeDisabled();
  await aiInput.fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await expect(
    page.getByText(
      "AI is unavailable right now. You can still add transactions manually.",
      { exact: true },
    ),
  ).toBeVisible();
  expect(
    api.requests
      .filter((request) => request.method === "POST")
      .map((request) => request.path),
  ).toEqual(["/api/v1/ai/parse"]);
  expect(api.rows).toHaveLength(70);
});

test("custom selects support keyboard selection, Escape and outside click", async ({
  page,
}) => {
  await mockApi(page, [transaction(1)]);
  await page.goto("/transactions");
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await openFilters(page);
  const type = page.getByRole("combobox", { name: "Type", exact: true });
  await type.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(type).toHaveText("Type: Income");
  await expect(type).toBeFocused();
  await type.click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await expect(type).toHaveText("Type: Income");
  await expect(type).toHaveAttribute("aria-expanded", "false");
  await type.click();
  await page
    .getByRole("heading", {
      name: page.viewportSize()!.width < 768 ? "Filters" : "Transactions",
      exact: true,
    })
    .click();
  if (page.viewportSize()!.width < 768)
    await expect(type).toHaveAttribute("aria-expanded", "false");
  else await expect(type).toBeHidden();
  await closeFilters(page);
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const category = dialog.getByRole("combobox", {
    name: "Category",
    exact: true,
  });
  await category.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(category).toBeFocused();
  await expect(category).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
});
