import { test, expect, openPage } from "./fixtures";

test("SPA navigation updates titles, descriptions and Open Graph on the temporary domain", async ({ page }) => {
  await openPage(page, "/services/therapy");
  const serviceTitle = await page.locator("main h1").textContent();
  await expect(page).toHaveTitle(new RegExp(`^${serviceTitle}`));
  await expect(page.locator('head meta[property="og:title"]')).toHaveAttribute("content", new RegExp(`^${serviceTitle}`));
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", "noindex,follow");
  await page.getByRole("link", { name: "Все услуги", exact: true }).click();
  await expect(page).toHaveTitle("Стоматологические услуги — Family Dent Душанбе");
  await expect(page.locator('head meta[name="description"]')).toHaveCount(1);
  await expect(page.locator('head meta[name="description"]')).toHaveAttribute("content", /ортодонтия/);
  await openPage(page, "/services/nonexistent-fixture");
  await expect(page).toHaveTitle("Услуга не найдена — Family Dent");
  await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0);
});
