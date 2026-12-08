import { expect, test } from "@playwright/test";
import type { Dashboard } from "../../src/api/analytics";
import { mockApi, transaction } from "./api";

const dashboard: Dashboard = {
  month: "2026-10",
  total_income: "3000.00",
  total_expenses: "1350.50",
  balance: "1649.50",
  total_transactions: 5,
  expense_transactions: 4,
  balance_series: [],
  comparison: null,
  categories: [
    { category: "Housing", amount: "1350.50", share_percent: "100.0" },
  ],
};

test("shares compact typography across all three pages without enlarging mobile cards", async ({
  page,
}, testInfo) => {
  const api = await mockApi(page, [transaction(1)]);
  api.dashboards["2026-10"] = structuredClone(dashboard);
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  const mobile = testInfo.project.name === "mobile";
  for (const [path, title] of [
    ["/", "Dashboard"],
    ["/transactions", "Transactions"],
    ["/assistant", "Assistant"],
  ]) {
    await page.goto(path);
    const heading = page.getByRole("heading", {
      name: mobile && path === "/assistant" ? "Assistant" : title,
      exact: true,
    });
    await expect(heading).toHaveCSS("font-size", mobile ? "24px" : "30px");
    await expect(heading).toHaveCSS("font-weight", mobile ? "500" : "600");
    await expect(page.locator(".page-description")).toHaveCSS(
      "font-size",
      "14px",
    );
    if (path === "/assistant") {
      if (mobile)
        await expect(
          page.getByRole("button", { name: "Financial context", exact: true }),
        ).toBeVisible();
      else
        await expect(page.locator(".assistant-context-card h2")).toHaveCount(2);
    } else await expect(page.locator(".financial-card")).toHaveCount(3);
    for (const section of await page
      .locator(".panel-heading h2, .assistant-context-card h2")
      .all()) {
      await expect(section).toHaveCSS("font-size", "18px");
      await expect(section).toHaveCSS("font-weight", "600");
    }
    for (const card of await page.locator(".financial-card").all()) {
      const size = await card
        .locator(".financial-value")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size).toBeLessThanOrEqual(30);
      expect(size).toBeGreaterThanOrEqual(14);
      const value = card.locator(".financial-value");
      const lineHeight = await value.evaluate((el) =>
        parseFloat(getComputedStyle(el).lineHeight),
      );
      expect((await value.boundingBox())!.height).toBeLessThanOrEqual(
        lineHeight + 1,
      );
      if (!mobile) {
        expect(size).toBe(30);
        await expect(card.locator("h2")).toHaveCSS("font-size", "14px");
        await expect(card.locator(".financial-card-icon")).toHaveCSS(
          "width",
          "42px",
        );
        await expect(card.locator(".financial-card-icon svg")).toHaveCSS(
          "width",
          "24px",
        );
        await expect(card.locator(".financial-card-icon svg")).toHaveCSS(
          "stroke-width",
          "1.75px",
        );
      }
      expect((await card.boundingBox())!.height).toBeLessThanOrEqual(110);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(
        `${title.toLowerCase().replaceAll(" ", "-")}.png`,
      ),
      fullPage: true,
    });
  }
});

test("large donut totals remain readable inside the ring at narrow widths", async ({
  page,
}) => {
  const api = await mockApi(page);
  api.dashboards["2026-10"] = {
    ...dashboard,
    total_expenses: "999999999999.99",
    categories: [
      {
        category: "Housing",
        amount: "999999999999.99",
        share_percent: "100.0",
      },
    ],
  };
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00Z"));
  await page.goto("/");
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const donut = page.locator(".spending-donut");
    await expect(donut.locator("span")).toHaveCSS("font-size", "12px");
    const metrics = await donut.evaluate((el) => {
      const amount = el.querySelector("strong")!;
      return {
        width: amount.getBoundingClientRect().width,
        diameter: el.getBoundingClientRect().width,
        font: parseFloat(getComputedStyle(amount).fontSize),
      };
    });
    expect(metrics.font).toBeGreaterThanOrEqual(12);
    expect(metrics.font).toBeLessThanOrEqual(24);
    expect(metrics.width).toBeLessThanOrEqual(metrics.diameter * 0.68);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
