import { expect, test } from "@playwright/test";

test("real PostgreSQL stack: reference totals, CRUD, search and AI unavailable", async ({
  page,
}) => {
  await page.goto("/?month=2026-10");
  await expect(page.locator(".summary-card.balance strong")).toHaveText("$1,649.50");
  await expect(page.locator(".summary-card.income strong")).toHaveText("$3,000.00");
  await expect(page.locator(".summary-card.expense strong")).toHaveText("$1,350.50");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByRole("button", { name: "Add transaction", exact: true }).click();
  let dialog = page.getByRole("dialog");
  const name = `Browser smoke ${test.info().project.name}`;
  await dialog.getByLabel("Amount", { exact: true }).fill("7.25");
  await dialog.getByLabel("Description").fill(name);
  await dialog.getByRole("button", { name: "Add transaction", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("textbox", { name: "Search transactions" }).fill(name);
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount", { exact: true }).fill("8.25");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".transaction-amount")).toContainText("8.25");
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(0);
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Ask a question" })
    .fill("What is my October 2026 balance?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("AI is unavailable right now. Please try again.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".user-message")).toHaveCount(1);
});
