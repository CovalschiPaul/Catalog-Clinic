"use strict";
const { test, expect } = require("@playwright/test");

async function readDownload(download) {
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("sample produces the documented baseline findings", async ({ page }) => {
  await page.locator("#demo").click();
  await expect(page.locator("#score")).toHaveText("38 / 100");
  await expect(page.locator("#rows")).toHaveText("16");
  await expect(page.locator("#bad")).toHaveText("10");
  await expect(page.locator("#finding-count")).toContainText("11 findings");
});

test("issue export contains record context and actionable recommendations", async ({ page }) => {
  await page.locator("#demo").click();
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#export-issues").click();
  const csv = await readDownload(await downloadPromise);
  expect(csv).toContain('"record","sku","severity","issue","detail","suggested_fix"');
  expect(csv).toContain('"Duplicate SKU"');
  expect(csv).toContain('"Resolve duplicate identifiers; keep separate variants unique."');
});

test("severity filtering and reversible cleanup preserve the original dataset", async ({ page }) => {
  await page.locator("#demo").click();
  await page.locator("#severity").selectOption("error");
  await expect(page.locator("#table")).toContainText("Duplicate SKU");
  await expect(page.locator("#table")).not.toContainText("Extra whitespace");

  await page.locator("#severity").selectOption("all");
  await page.locator("#cleanup").click();
  await expect(page.locator("#score")).toHaveText("53 / 100");
  await expect(page.locator("#rows")).toHaveText("15");
  await expect(page.locator("#bad")).toHaveText("7");

  await page.locator("#undo").click();
  await expect(page.locator("#score")).toHaveText("38 / 100");
  await expect(page.locator("#rows")).toHaveText("16");
  await expect(page.locator("#bad")).toHaveText("10");
});

test("imports a custom CSV with a quoted multiline title", async ({ page }) => {
  await page.locator("#file").setInputFiles({
    name: "custom-catalog.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('sku,title,price\n001,"First line\nSecond line",12.50')
  });
  await expect(page.locator("#filename")).toHaveText("custom-catalog.csv");
  await expect(page.locator("#rows")).toHaveText("1");
  await expect(page.locator("#score")).toHaveText("100 / 100");
});

test("malformed CSV receives a clear error without crashing the page", async ({ page }) => {
  await page.locator("#file").setInputFiles({
    name: "broken.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('sku,title,price\n001,"unfinished')
  });
  await expect(page.locator("#message")).toContainText("Malformed CSV");
  await expect(page.locator("#demo")).toBeEnabled();
});
