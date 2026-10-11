import { test, expect } from "@playwright/test";
const configured = Boolean(process.env.E2E_PASSWORD);
test.skip(
  !configured,
  "Requires isolated backend, frontend and E2E_PASSWORD; see backend/scripts/verify-local.js",
);
async function login(page, role) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(`${role}@e2e.example.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
}
test("stock receipt, role routing, FEFO, retry recovery, reports and navigation", async ({
  page,
}) => {
  const code = `E2E-${Date.now()}`;
  await login(page, "manager");
  await expect(page.getByRole('heading', {name:'Inventory overview'})).toBeVisible();
  await page.screenshot({path:'test-results/dashboard-desktop.png',fullPage:true});
  await page.getByRole("link", { name: "Medicines", exact: true }).click();
  await page.getByRole("link", { name: "+ Add medicine" }).click();
  for (const [label, value] of [
    ["Medicine code", code],
    ["Medicine name", "Browser test medicine"],
    ["Generic name (optional)", "Synthetic"],
    ["Category", "Tests"],
    ["Dosage form", "Tablet"],
    ["Strength", "1mg"],
    ["Stock unit", "tablet"],
    ["Selling unit price (LKR)", "1.25"],
    ["Reorder level", "5"],
  ])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Save medicine" }).click();
  await expect(
    page.getByRole("heading", { name: "Browser test medicine" }),
  ).toBeVisible();
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Colombo",
  });
  const later = (days) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  for (const [batch, quantity, days] of [
    ["A", "5", 30],
    ["B", "5", 60],
  ]) {
    await page.getByRole("link", { name: "Receive batch" }).click();
    await page.getByLabel("Batch number").fill(`${code}-${batch}`);
    await page.getByLabel("Received date").fill(today);
    await page.getByLabel("Expiry date").fill(later(days));
    await page.getByLabel("Received quantity").fill(quantity);
    if (batch === 'A') {
      await page.getByLabel('Expiry date').fill(today);
      await page.getByRole('button', {name:'Receive batch',exact:true}).click();
      await expect(page.getByRole('alert')).toContainText('Expiry must be after today');
      await expect(page.getByLabel('Batch number')).toHaveValue(`${code}-${batch}`);
      await page.getByLabel('Expiry date').fill(later(days));
    }
    await page
      .getByRole("button", { name: "Receive batch", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Batch inventory" }),
    ).toBeVisible();
  }
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Batch inventory" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/\.csv$/);
  await page.getByRole("button", { name: "Log out" }).click();
  await login(page, "cashier");
  await expect(
    page.getByRole("heading", { name: "Record a sale" }),
  ).toBeVisible();
  await page.getByLabel("Search medicine").fill(code);
  await expect(
    page.getByRole("option", { name: /Browser test medicine/ }),
  ).toBeAttached();
  await page
    .getByLabel("Medicine", { exact: true })
    .selectOption({
      label: await page
        .getByRole("option", { name: /Browser test medicine/ })
        .textContent(),
    });
  await page.getByLabel("Quantity", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Preview FEFO allocation" }).click();
  await expect(
    page.getByRole("button", { name: "Confirm sale", exact: true }),
  ).toBeVisible();
  let intercepted = false;
  await page.route("**/api/sales", async (route) => {
    if (route.request().method() === "POST" && !intercepted) {
      intercepted = true;
      await route.fetch();
      await route.abort("connectionfailed");
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Confirm sale", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Retry sale confirmation" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retry sale confirmation" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Sale recorded successfully",
  );
  await expect(page.locator('.sale-total strong')).toContainText('10.00');
  await page.screenshot({path:'test-results/sale-desktop.png',fullPage:true});
  await page.goto("/reports");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Sale history" })).toBeVisible();
  await page.getByRole("link", { name: "Sale history" }).click();
  await expect(
    page.getByRole("heading", { name: "Sale history" }),
  ).toBeVisible();
  await page.screenshot({path:'test-results/sales-mobile.png',fullPage:true});
});
