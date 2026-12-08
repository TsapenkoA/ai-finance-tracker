import { expect, test } from "@playwright/test";

import { mockApi, transaction } from "./api";

test("AI fields disclose Google data sharing and placeholders meet text contrast", async ({
  page,
}) => {
  await mockApi(page);
  await page.goto("/transactions");
  await expect(
    page.getByText(
      "Text is sent to Google Gemini. Review the draft before saving.",
    ),
  ).toBeVisible();
  const ratios = await page
    .locator("#ai-transaction, .transaction-search input")
    .evaluateAll((inputs) =>
      inputs.map((input) => {
        const parse = (value: string) => value.match(/[\d.]+/g)!.map(Number);
        let node: Element | null = input;
        let background = [255, 255, 255];
        while (node) {
          const color = parse(getComputedStyle(node).backgroundColor);
          if (color.length === 3 || color[3] === 1) {
            background = color.slice(0, 3);
            break;
          }
          node = node.parentElement;
        }
        const style = getComputedStyle(input, "::placeholder");
        const color = parse(style.color);
        const alpha = (color[3] ?? 1) * Number(style.opacity);
        const foreground = color
          .slice(0, 3)
          .map((value, i) => value * alpha + background[i] * (1 - alpha));
        const luminance = (rgb: number[]) =>
          rgb
            .map((value) => {
              value /= 255;
              return value <= 0.04045
                ? value / 12.92
                : ((value + 0.055) / 1.055) ** 2.4;
            })
            .reduce(
              (sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i],
              0,
            );
        const a = luminance(background),
          b = luminance(foreground);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      }),
    );
  expect(ratios).toHaveLength(2);
  for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await expect(
    page.getByText(
      "Questions and relevant financial summaries are sent to Google Gemini.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toHaveAttribute("aria-describedby", "assistant-data-notice");
});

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
    ["Assistant", "Assistant"],
  ]) {
    const link = navigation.getByRole("link", { name: label, exact: true });
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("heading", {
        name:
          label === "Assistant" && testInfo.project.name === "mobile"
            ? "Assistant"
            : heading,
        exact: true,
      }),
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
