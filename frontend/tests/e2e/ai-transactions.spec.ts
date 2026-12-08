import { expect, test } from "@playwright/test";
import { mockApi } from "./api";

test("parse and cancel do not save; an edited draft saves only after confirmation", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.aiUnavailable = false;
  await page.goto("/transactions");
  const input = page.getByPlaceholder("Bought coffee for $5");
  await expect(input).toHaveAttribute("maxlength", "500");
  await input.fill("Bought coffee for $5");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Review AI transaction" });
  await expect(dialog.getByLabel("Amount (USD)")).toHaveValue("5.00");
  expect(api.rows).toHaveLength(0);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(dialog).toContainText("Confirm");
  await expect(
    page.getByRole("textbox", { name: "Search transactions" }),
  ).not.toBeFocused();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(input).toBeFocused();
  expect(api.rows).toHaveLength(0);
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  await dialog.getByLabel("Amount (USD)").fill("7.25");
  await dialog.getByLabel("Description").fill("Кава з молоком");
  let release!: () => void;
  api.holdConfirm = new Promise<void>((resolve) => {
    release = resolve;
  });
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByText("Transaction added.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".transaction-row")).toContainText(
    "Кава з молоком",
  );
  expect(
    api.requests.filter((request) => request.path.endsWith("/ai/confirm")),
  ).toHaveLength(1);
  expect(api.rows).toHaveLength(1);
  expect(api.rows[0]).toMatchObject({
    amount: "7.25",
    description: "Кава з молоком",
    source: "ai",
  });
});

test("missing amount opens a partial form and invalid confirmation writes nothing", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.aiUnavailable = false;
  api.aiDraft.amount = null;
  api.aiMessage = "Could not determine the amount. Please enter it manually.";
  await page.goto("/transactions");
  await page.getByPlaceholder("Bought coffee for $5").fill("Bought coffee");
  await page.getByRole("button", { name: "Parse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Review AI transaction" });
  await expect(dialog.getByText(api.aiMessage)).toBeVisible();
  await expect(dialog.getByLabel("Amount (USD)")).toHaveValue("");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  expect(
    api.requests.some((request) => request.path.endsWith("/ai/confirm")),
  ).toBe(false);
  await dialog.getByLabel("Amount (USD)").fill("5.00");
  api.saveStatus = 503;
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Could not save transaction.",
  );
  await expect(dialog.getByLabel("Amount (USD)")).toHaveValue("5.00");
  expect(api.rows).toHaveLength(0);
  api.saveStatus = 0;
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(api.rows).toHaveLength(1);
});

for (const message of [
  "Please add one transaction at a time.",
  "Only USD is supported.",
]) {
  test(`parse rejection: ${message}`, async ({ page }) => {
    const api = await mockApi(page);
    await page.route("**/api/v1/ai/parse", (route) =>
      route.fulfill({
        status: route.request().method() === "OPTIONS" ? 204 : 422,
        contentType: "application/json",
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "POST,OPTIONS",
          "access-control-allow-headers": "Content-Type, X-Timezone-Offset",
        },
        body: JSON.stringify({ message }),
      }),
    );
    await page.goto("/transactions");
    await page
      .getByPlaceholder("Bought coffee for $5")
      .fill("Unsupported input");
    await page.getByRole("button", { name: "Parse", exact: true }).click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(api.rows).toHaveLength(0);
    await page
      .getByRole("button", { name: "Add transaction", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Add transaction" }),
    ).toBeVisible();
  });
}
