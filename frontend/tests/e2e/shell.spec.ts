import { expect, test } from "@playwright/test";

import { mockApi, transaction } from "./api";

test("shared shell supports keyboard navigation on every screen", async ({
  page,
}, testInfo) => {
  await mockApi(page, [
    transaction(1),
    transaction(2, {
      type: "income",
      category: "Salary",
      amount: "3000.00",
      description: "Monthly salary",
    }),
  ]);
  if (testInfo.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await expect(page).toHaveTitle("FinTrack — AI Finance Tracker");
  await expect(page.getByRole("link", { name: "FinTrack home" })).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });

  for (const [label, heading] of [
    ["Dashboard", "Dashboard"],
    ["Transactions", "Transactions"],
    ["Assistant", "Finance Assistant"],
  ]) {
    const link = navigation.getByRole("link", { name: label, exact: true });
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    if (label === "Transactions")
      await expect(page.locator(".transaction-row")).toHaveCount(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const box = await navigation.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      if (testInfo.project.name === "mobile")
        expect(box.y + box.height).toBeLessThanOrEqual(801);
      else expect(box.y).toBeLessThan(100);
    }
    await page.screenshot({
      path: testInfo.outputPath(`${label.toLowerCase()}.png`),
      fullPage: true,
    });
  }

  await page.getByRole("link", { name: "Skip to content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});
