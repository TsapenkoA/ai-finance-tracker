import { expect, test } from "@playwright/test";
import { answer, mockApi, row } from "./fixtures";

test("cursor list groups dates, keeps totals and loads 50 more", async ({ page }) => {
  await mockApi(
    page,
    Array.from({ length: 108 }, (_, i) => row(i + 1)),
  );
  await page.goto("/transactions");
  await expect(page.locator(".transaction-row")).toHaveCount(50);
  await expect(page.getByText("Showing 50 of 108 transactions")).toBeVisible();
  await expect(page.locator(".date-group")).toHaveCount(1);
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(100);
  await page.reload();
  await expect(page.locator(".transaction-row")).toHaveCount(100);
});
test("search, filters and period survive navigation", async ({ page }) => {
  await mockApi(page, [row(), row(2, { description: "Rent", category: "Housing" })]);
  await page.goto("/transactions?category=Food");
  await page.getByRole("textbox", { name: "Search transactions" }).fill("Coffee");
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await page.getByLabel("Selected month", { exact: true }).fill("2026-09");
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Search transactions" })).toHaveValue("Coffee");
  await expect(page).toHaveURL(/category=Food/);
});
test("manual creation, editing and deletion preserve keyboard flow", async ({ page }) => {
  const api = await mockApi(page, []);
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Add transaction", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount", { exact: true }).fill(".5");
  await dialog.getByLabel("Description", { exact: true }).fill("Keyboard coffee");
  await dialog.getByRole("button", { name: "Add transaction", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(api.posts[0].amount).toBe("0.5");
  await expect(page.getByRole("button", { name: "Add transaction", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Actions for Keyboard coffee" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Description").fill("Edited coffee");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Edited coffee", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Actions for Edited coffee" })).toBeFocused();
  await page.getByRole("button", { name: "Actions for Edited coffee" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator(".transaction-row")).toHaveCount(0);
});
test("changed draft after a known failure never saves the earlier body", async ({ page }) => {
  const api = await mockApi(page, []);
  api.saveStatus = 503;
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Add transaction", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount", { exact: true }).fill("5");
  await dialog.getByLabel("Description").fill("Earlier draft");
  await dialog.getByRole("button", { name: "Add transaction", exact: true }).click();
  await expect(dialog.getByText("Please try again.", { exact: true })).toBeVisible();
  await dialog.getByLabel("Description").fill("Latest draft");
  api.saveStatus = 0;
  await dialog.getByRole("button", { name: "Check and retry" }).click();
  await expect(dialog).toHaveCount(0);
  expect(api.rows).toHaveLength(1);
  expect(api.rows[0].description).toBe("Latest draft");
});
test("lost save response reconciles receipt without duplicate POST", async ({ page }) => {
  const api = await mockApi(page, []);
  api.lostCreate = true;
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Add transaction", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount", { exact: true }).fill("5");
  await dialog.getByLabel("Description").fill("Lost response");
  await dialog.getByRole("button", { name: "Add transaction", exact: true }).click();
  await expect(dialog.getByText(/Could not connect/)).toBeVisible();
  await dialog.getByRole("button", { name: "Check and retry" }).click();
  await expect(dialog).toHaveCount(0);
  expect(api.rows).toHaveLength(1);
  expect(api.posts).toHaveLength(1);
});
test("version conflicts retain draft and require explicit overwrite", async ({ page }) => {
  const api = await mockApi(page);
  api.conflict = true;
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Actions for Coffee 1" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Description").fill("My draft");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByText("The saved record has changed")).toBeVisible();
  await expect(dialog.getByLabel("Description")).toHaveValue("My draft");
  await dialog.getByRole("button", { name: "Overwrite with my changes" }).click();
  await expect(dialog).toHaveCount(0);
  expect(api.rows[0].description).toBe("My draft");
});
test("dirty form, Escape, focus trap and search shortcut", async ({ page }) => {
  await mockApi(page);
  await page.goto("/transactions");
  await expect(page.locator(".transaction-row")).toHaveCount(1);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("textbox", { name: "Search transactions" })).toBeFocused();
  await page.getByRole("button", { name: "Add transaction", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Description").fill("Unsaved draft");
  await page.keyboard.press("Control+k");
  await expect(dialog.getByLabel("Description")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog.getByText("Leave without saving?")).toBeVisible();
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(dialog.getByLabel("Description")).toHaveValue("Unsaved draft");
});
test("AI parsing disables manual form and cancel never writes", async ({ page }) => {
  const api = await mockApi(page, []);
  api.delay = 500;
  await page.goto("/transactions");
  await page.getByPlaceholder("Bought coffee for $5").fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await expect(page.getByRole("button", { name: "Add transaction", exact: true })).toBeDisabled();
  const dialog = page.getByRole("dialog", { name: "Review AI transaction" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(api.posts).toHaveLength(0);
});
test("Assistant request survives navigation, retry does not duplicate question", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.delay = 500;
  api.aiFails = true;
  await page.goto("/assistant");
  await page.getByRole("textbox", { name: "Ask a question" }).fill("Where did my money go?");
  await page.getByRole("button", { name: "Send question" }).click();
  await page.getByRole("link", { name: "Transactions", exact: true }).click();
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await expect(
    page.getByText("AI is unavailable right now. Please try again.", { exact: true }),
  ).toBeVisible();
  api.aiFails = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".answer-text")).toHaveText(answer.answer);
  await expect(page.locator(".user-message")).toHaveCount(1);
  expect(api.asks).toBe(2);
  await page.reload();
  await expect(page.locator(".answer-text")).toHaveText(answer.answer);
});
test("invalid AI response is retryable without duplicating the question", async ({ page }) => {
  const api = await mockApi(page);
  api.aiInvalid = true;
  await page.goto("/assistant");
  await page.getByRole("textbox", { name: "Ask a question" }).fill("What was my October balance?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText("AI returned an invalid response. Please try again.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".user-message")).toHaveCount(1);
  api.aiInvalid = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".answer-text")).toHaveText(answer.answer);
  await expect(page.locator(".user-message")).toHaveCount(1);
  expect(api.asks).toBe(2);
});

test("All time removes comparison completely, category links filter transactions", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto("/?month=all");
  await expect(page.getByRole("heading", { name: "Monthly comparison" })).toHaveCount(0);
  await page.getByRole("button", { name: "Housing", exact: true }).click();
  await expect(page).toHaveURL(/category=Housing/);
  await expect(page).toHaveURL(/type=expense/);
});
for (const width of [320, 360, 375, 390, 400, 414, 430])
  test(`mobile pages fit ${width}px and composer remains visible`, async ({ page }) => {
    await page.setViewportSize({ width, height: 636 });
    await mockApi(page);
    for (const route of ["/?month=2026-10", "/transactions", "/assistant"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await expect(page.getByRole("button", { name: "Send question" })).toBeInViewport();
    await page.getByRole("button", { name: "Context", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(
      page.getByRole("dialog").getByRole("heading", { name: "Spending by category" }),
    ).toBeVisible();
  });
