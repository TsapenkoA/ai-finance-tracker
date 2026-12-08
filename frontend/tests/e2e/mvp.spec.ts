import { expect, test } from "@playwright/test";
import type { Dashboard } from "../../src/api/analytics";
import { mockApi, openTransactionActions } from "./api";

function financialSnapshot(amount: "0.00" | "5.00" | "7.25"): Dashboard {
  return {
    month: "2026-10",
    total_income: "0.00",
    total_expenses: amount,
    balance: amount === "0.00" ? "0.00" : `-${amount}`,
    total_transactions: amount === "0.00" ? 0 : 1,
    expense_transactions: amount === "0.00" ? 0 : 1,
    categories:
      amount === "0.00"
        ? []
        : [{ category: "Food", amount, share_percent: "100.0" }],
    balance_series:
      amount === "0.00" ? [] : [{ date: "2026-10-24", balance: `-${amount}` }],
    comparison: null,
  };
}

test("manual CRUD refreshes all pages while earlier assistant answers remain snapshots", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  const api = await mockApi(page);
  api.dashboards["2026-10"] = financialSnapshot("0.00");
  await page.route("**/api/v1/assistant", (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST,OPTIONS",
      "access-control-allow-headers": "Content-Type, X-Timezone-Offset",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    const data = structuredClone(api.dashboards["2026-10"]);
    return route.fulfill({
      status: 200,
      headers,
      contentType: "application/json",
      body: JSON.stringify({
        answer: data.total_transactions
          ? `Period: October 2026. The balance was -$${data.total_expenses}.`
          : "I don't have any transactions for this period yet.",
        period: "2026-10",
        status: data.total_transactions ? "answered" : "no_data",
        answer_source: "template",
        data_used: {
          captured_at: "2026-10-24T12:00:00Z",
          intent: "balance",
          category: null,
          dashboard: data,
          comparison: null,
          comparison_totals: null,
          facts: [],
        },
      }),
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "No transactions for October 2026." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page
    .getByPlaceholder("Bought coffee for $5")
    .fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await expect(
    page.getByText(
      "AI is unavailable right now. You can still add transactions manually.",
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  let dialog = page.getByRole("dialog", { name: "Add transaction" });
  await dialog.getByLabel("Amount (USD)").fill("5.00");
  await dialog.getByRole("combobox", { name: "Category", exact: true }).click();
  await dialog.getByRole("option", { name: "Food", exact: true }).click();
  await dialog.getByLabel("Description").fill("Acceptance coffee");
  api.dashboards["2026-10"] = financialSnapshot("5.00");
  await dialog
    .getByRole("button", { name: "Add transaction", exact: true })
    .click();
  await expect(
    page.getByText("Transaction added.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.getByRole("article", { name: "Balance", exact: true }),
  ).toContainText("-$5.00");
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("What is my balance?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-answer")).toContainText("-$5.00");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await openTransactionActions(page, "Acceptance coffee");
  await page
    .getByRole("button", { name: "Edit Acceptance coffee", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Edit transaction" });
  await dialog.getByLabel("Amount (USD)").fill("7.25");
  api.dashboards["2026-10"] = financialSnapshot("7.25");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Transaction updated.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.getByRole("article", { name: "Balance", exact: true }),
  ).toContainText("-$7.25");
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toContainText("-$5.00");
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("What is my balance now?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-answer").last()).toContainText(
    "-$7.25",
  );
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await openTransactionActions(page, "Acceptance coffee");
  await page
    .getByRole("button", { name: "Delete Acceptance coffee", exact: true })
    .click();
  api.dashboards["2026-10"] = financialSnapshot("0.00");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete transaction", exact: true })
    .click();
  await expect(
    page.getByText("Transaction deleted.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No transactions for October 2026." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("What is my balance now?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".assistant-answer").last()).toHaveText(
    "I don't have any transactions for this period yet.",
  );
  await expect(page.locator(".assistant-answer").first()).toContainText(
    "-$5.00",
  );
  expect(api.rows).toHaveLength(0);
});
