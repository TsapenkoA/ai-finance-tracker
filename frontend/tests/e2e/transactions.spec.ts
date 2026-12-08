import { expect, test } from "@playwright/test";

import {
  mockApi,
  transaction,
  openFilters,
  closeFilters,
  openTransactionActions,
} from "./api";

test("deleting the last record on a page returns to an existing page with selection totals", async ({
  page,
}) => {
  await mockApi(
    page,
    Array.from({ length: 51 }, (_, index) => transaction(index + 1)),
  );
  await page.goto("/transactions");
  await expect(page.getByText("$255.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await expect(page.getByText("$255.00", { exact: true })).toBeVisible();
  await openTransactionActions(page, "Coffee 1");
  await page
    .getByRole("button", { name: "Delete Coffee 1", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(page.getByText("Showing 1–50 of 50 transactions")).toBeVisible();
  await expect(page.getByText("$250.00", { exact: true })).toBeVisible();
  await expect(page.locator(".transaction-row")).toHaveCount(50);
  await expect(
    page.getByRole("button", { name: "Previous page" }),
  ).toBeDisabled();
});

test("creates, edits and deletes transactions with refreshed results", async ({
  page,
}) => {
  const api = await mockApi(page);
  await page.goto("/transactions");
  await expect(
    page.getByRole("heading", { name: "No transactions yet" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  let dialog = page.getByRole("dialog", { name: "Add transaction" });
  await dialog.getByLabel("Amount (USD)").fill("24.50");
  await dialog.getByRole("combobox", { name: "Category", exact: true }).click();
  await dialog.getByRole("option", { name: "Transport", exact: true }).click();
  await dialog.getByRole("button", { name: /^Date:/ }).click();
  await dialog.getByLabel("Choose date", { exact: true }).fill("2026-10-01");
  await dialog.getByRole("button", { name: "Apply date", exact: true }).click();
  await dialog.getByLabel("Description").fill("Airport taxi");
  await dialog
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(
    page.getByText("Transaction added.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("−$24.50", { exact: true })).toBeVisible();
  await expect(page.locator("time")).toHaveText("Oct 01, 2026");

  await openTransactionActions(page, "Airport taxi");
  await page
    .getByRole("button", { name: "Edit Airport taxi", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Edit transaction" });
  await dialog.getByRole("radio", { name: "Income", exact: true }).check();
  await expect(dialog.getByLabel("Category")).toHaveText("Other income");
  await dialog.getByLabel("Amount (USD)").fill("3000.00");
  await dialog.getByRole("combobox", { name: "Category", exact: true }).click();
  await dialog.getByRole("option", { name: "Salary", exact: true }).click();
  await dialog.getByLabel("Description").fill("October salary");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Transaction updated.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("+$3,000.00", { exact: true })).toBeVisible();
  expect(
    api.requests.find((request) => request.method === "POST")?.body?.amount,
  ).toBe("24.50");
  expect(
    api.requests.find((request) => request.method === "PATCH")?.body,
  ).not.toHaveProperty("source");

  await openTransactionActions(page, "October salary");
  await page
    .getByRole("button", { name: "Delete October salary", exact: true })
    .click();
  const confirmation = page.getByRole("dialog", {
    name: "Delete transaction?",
  });
  await expect(
    confirmation.getByRole("button", { name: "Cancel" }),
  ).toBeFocused();
  expect(
    api.requests.filter((request) => request.method === "DELETE"),
  ).toHaveLength(0);
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("October salary", { exact: true })).toBeVisible();
  await openTransactionActions(page, "October salary");
  await page
    .getByRole("button", { name: "Delete October salary", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(
    page.getByText("Transaction deleted.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No transactions yet" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add transaction", exact: true }),
  ).toBeFocused();
});

test("rejects invalid form data and preserves values after server validation", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.saveStatus = 422;
  await page.goto("/transactions");
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (USD)").fill("1.001");
  await dialog.getByLabel("Description").fill("Coffee");
  await dialog
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(dialog.getByLabel("Amount (USD)")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(
    api.requests.filter((request) => request.method === "POST"),
  ).toHaveLength(0);
  await dialog.getByLabel("Amount (USD)").fill("5.00");
  await dialog
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(
    dialog.getByText("Amount rejected by server.", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Amount (USD)")).toBeFocused();
  await expect(dialog.getByLabel("Description")).toHaveValue("Coffee");
  api.saveStatus = 0;
  await dialog
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(
    page.getByText("Transaction added.", { exact: true }),
  ).toBeVisible();
});

test("applies filters, rejects reversed dates and resets pagination", async ({
  page,
}) => {
  const api = await mockApi(page, [
    transaction(1),
    transaction(2, {
      type: "income",
      category: "Salary",
      description: "Salary",
      amount: "3000.00",
      date: "2026-10-02",
    }),
  ]);
  await page.goto("/transactions");
  const filters = await openFilters(page);
  await filters.getByRole("combobox", { name: "Type", exact: true }).click();
  await filters.getByRole("option", { name: "Income", exact: true }).click();
  await filters
    .getByRole("combobox", { name: "Category", exact: true })
    .click();
  await filters.getByRole("option", { name: "Salary", exact: true }).click();
  await filters.getByRole("button", { name: /^Date range/ }).click();
  await filters.getByLabel("From", { exact: true }).fill("2026-10-03");
  await filters.getByLabel("To", { exact: true }).fill("2026-10-02");
  await filters.getByRole("button", { name: "Apply dates" }).click();
  await expect(
    filters.getByText("End date must not be earlier than start date."),
  ).toBeVisible();
  await filters.getByLabel("From", { exact: true }).fill("2026-10-02");
  await filters.getByRole("button", { name: "Apply dates" }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await expect(
    page.locator(".description-content").getByText("Salary", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(
      () =>
        api.requests
          .filter((request) => request.path.endsWith("/transactions"))
          .at(-1)?.params,
    )
    .toMatchObject({
      type: "income",
      category: "Salary",
      date_from: "2026-10-02",
      date_to: "2026-10-02",
      page: "1",
    });
  await filters.getByRole("combobox", { name: "Type", exact: true }).click();
  await filters.getByRole("option", { name: "Expense", exact: true }).click();
  await expect(filters.getByLabel("Category")).toHaveText("Category: All");
  await expect(
    page.getByRole("heading", { name: "No matching transactions" }),
  ).toBeVisible();
  await filters.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(2);
});

test("navigates numbered pages and retains filters", async ({ page }) => {
  const api = await mockApi(
    page,
    Array.from({ length: 70 }, (_, index) => transaction(index + 1)),
  );
  await page.goto("/transactions");
  const filters = await openFilters(page);
  await filters
    .getByRole("combobox", { name: "Category", exact: true })
    .click();
  await filters.getByRole("option", { name: "Food", exact: true }).click();
  await closeFilters(page);
  await expect(page.locator(".transaction-row")).toHaveCount(50);
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(20);
  await expect(
    page.getByText("Showing 51–70 of 70 transactions"),
  ).toBeVisible();
  expect(
    api.requests.filter((request) => request.params.page === "2").at(-1)
      ?.params,
  ).toMatchObject({ category: "Food", page: "2", limit: "50" });
  await page.getByRole("combobox", { name: "Rows per page" }).click();
  await page.getByRole("option", { name: "25", exact: true }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(25);
  await expect(page.getByText("Showing 1–25 of 70 transactions")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Previous page" }),
  ).toBeDisabled();
});

test("shows loading and allows retrying a failed page", async ({ page }) => {
  const api = await mockApi(
    page,
    Array.from({ length: 51 }, (_, index) => transaction(index + 1)),
  );
  let release!: () => void;
  api.holdList = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.goto("/transactions");
  await expect(
    page.getByText("Loading transactions…", { exact: true }),
  ).toBeVisible();
  release();
  await expect(page.locator(".transaction-row")).toHaveCount(50);
  api.moreFails = true;
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Could not load transactions.",
  );
  api.moreFails = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(1);
});

test("recovers from initial list and category failures", async ({ page }) => {
  const api = await mockApi(page);
  api.listFails = true;
  api.categoriesFail = true;
  await page.goto("/transactions");
  await expect(
    page.getByRole("alert").filter({ hasText: "Could not load categories." }),
  ).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "Could not load transactions." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add transaction", exact: true }),
  ).toBeDisabled();
  api.listFails = false;
  api.categoriesFail = false;
  await page
    .getByRole("alert")
    .filter({ hasText: "Could not load categories." })
    .locator("..")
    .getByRole("button", { name: "Retry", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Add transaction", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No transactions yet" }),
  ).toBeVisible();
});

test("keeps a failed delete in the dialog until retry succeeds", async ({
  page,
}) => {
  const api = await mockApi(page, [transaction(1)]);
  api.deleteFails = true;
  await page.goto("/transactions");
  await openTransactionActions(page, "Coffee 1");
  await page
    .getByRole("button", { name: "Delete Coffee 1", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Could not delete transaction.",
  );
  expect(api.rows).toHaveLength(1);
  api.deleteFails = false;
  await dialog
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(
    page.getByText("Transaction deleted.", { exact: true }),
  ).toBeVisible();
});

test("supports keyboard submission, focus containment and Escape", async ({
  page,
}) => {
  await mockApi(page, [transaction(1)]);
  await page.goto("/transactions");
  await openTransactionActions(page, "Coffee 1");
  const edit = page.getByRole("button", { name: "Edit Coffee 1", exact: true });
  await edit.focus();
  await page.keyboard.press("Enter");
  let dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("radio", { name: "Expense", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    dialog.getByRole("button", { name: "Save changes" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Actions for Coffee 1", exact: true }),
  ).toBeFocused();
  await openTransactionActions(page, "Coffee 1");
  await edit.press("Enter");
  dialog = page.getByRole("dialog");
  await page.keyboard.press("ArrowRight");
  await expect(
    dialog.getByRole("radio", { name: "Income", exact: true }),
  ).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("Amount (USD)")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("3000.00");
  for (
    let index = 0;
    index < 10 &&
    !(await dialog
      .getByRole("button", { name: "Save changes" })
      .evaluate((element) => element === document.activeElement));
    index++
  )
    await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Save changes" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Transaction updated.", { exact: true }),
  ).toBeVisible();
  await openTransactionActions(page, "Coffee 1");
  await page
    .getByRole("button", { name: "Delete Coffee 1", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Cancel" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Transaction deleted.", { exact: true }),
  ).toBeVisible();
});

test("handles long descriptions and large amounts without horizontal overflow", async ({
  page,
}, testInfo) => {
  await mockApi(page, [
    transaction(1, {
      description: "Longdescription".repeat(15),
      amount: "999999999999.99",
    }),
    transaction(2, {
      type: "income",
      category: "Salary",
      amount: "3000.00",
      description: "Monthly salary",
      date: "2026-10-02",
    }),
  ]);
  await page.goto("/transactions");
  await expect(page.locator(".transaction-row")).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("transactions.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("transaction-form.png"),
    fullPage: true,
  });
});

test("editor shows an English date and closes with focus restored", async ({
  page,
}, testInfo) => {
  await mockApi(page, [transaction(1)]);
  await page.goto("/transactions");
  await openTransactionActions(page, "Coffee 1");
  const edit = page.getByRole("button", { name: "Edit Coffee 1", exact: true });
  await edit.click();
  const dialog = page.getByRole("dialog");
  const date = dialog.getByRole("button", { name: /^Date:/ });
  await expect(date).toHaveText("Oct 01, 2026");
  await date.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(date).toBeFocused();
  await expect(
    dialog.getByPlaceholder("What was this transaction for?"),
  ).toHaveValue("Coffee 1");
  await dialog.screenshot({ path: testInfo.outputPath("editor.png") });
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Actions for Coffee 1", exact: true }),
  ).toBeFocused();
});
