import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mockApi, transaction, openContext, closeAssistantSheet } from "./api";

async function setup(page: Page) {
  const api = await mockApi(page, [transaction(1)]);
  api.dashboards["2026-10"] = {
    month: "2026-10",
    total_income: "0.00",
    total_expenses: "5.00",
    balance: "-5.00",
    total_transactions: 1,
    expense_transactions: 1,
    categories: [{ category: "Food", amount: "5.00", share_percent: "100.0" }],
    comparison: null,
    balance_series: [],
  };
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
}

test("theme preference survives navigation and reload and can be changed with the keyboard", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "light");
  const toggle = page.getByRole("button", { name: "Switch to dark theme" });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveCSS("color-scheme", "dark");
  expect(
    await page.evaluate(() => localStorage.getItem("fintrack-theme")),
  ).toBe("dark");
  for (const title of ["Transactions", "Assistant", "Dashboard"]) {
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: title, exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Switch to light theme" }),
    ).toBeVisible();
    await expect(root).toHaveAttribute("data-theme", "dark");
  }
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");
});

async function checkContrast(page: Page) {
  const issues = await page
    .locator(
      "h1, .financial-card h2, .financial-value, .spending-donut strong, .spending-name, .assistant-welcome h2, .assistant-context-card h2, .dialog-title, .field label, .select-trigger, .date-picker-trigger, .button-primary, .theme-toggle",
    )
    .evaluateAll((elements) =>
      elements
        .filter(
          (el) =>
            el.getBoundingClientRect().width &&
            el.getBoundingClientRect().height,
        )
        .flatMap((el) => {
          const rgb = (color: string) => color.match(/[\d.]+/g)!.map(Number);
          const luminance = (values: number[]) =>
            values
              .slice(0, 3)
              .map((value) => {
                value /= 255;
                return value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4;
              })
              .reduce(
                (sum, value, index) =>
                  sum + value * [0.2126, 0.7152, 0.0722][index],
                0,
              );
          let node: Element | null = el;
          let background = [255, 255, 255];
          while (node) {
            const color = rgb(getComputedStyle(node).backgroundColor);
            if (color.length === 3 || color[3] === 1) {
              background = color;
              break;
            }
            node = node.parentElement;
          }
          const a = luminance(rgb(getComputedStyle(el).color)),
            b = luminance(background);
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          return ratio < 4.5
            ? [{ element: el.className || el.tagName, ratio }]
            : [];
        }),
    );
  expect(issues).toEqual([]);
}

test("dark pages, financial charts and transaction dialogs remain readable at phone and desktop widths", async ({
  page,
}, testInfo) => {
  await setup(page);
  await page.addInitScript(() =>
    localStorage.setItem("fintrack-theme", "dark"),
  );
  for (const width of testInfo.project.name === "mobile"
    ? [320, 400, 430]
    : [1280]) {
    await page.setViewportSize({
      width,
      height: testInfo.project.name === "mobile" ? 636 : 900,
    });
    for (const [path, title] of [
      ["/", "Dashboard"],
      ["/transactions", "Transactions"],
      ["/assistant", "Assistant"],
    ]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await checkContrast(page);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (path === "/transactions") {
        await page
          .getByRole("button", { name: "Add transaction", exact: true })
          .click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await checkContrast(page);
        await page.keyboard.press("Escape");
      }
      if (path === "/assistant") {
        await openContext(page);
        await checkContrast(page);
        await closeAssistantSheet(page);
      }
      if (width === 400 || width === 1280)
        await page.screenshot({
          path: testInfo.outputPath(`${title}-dark-${width}.png`),
        });
    }
  }
});
