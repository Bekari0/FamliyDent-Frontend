import { test, expect, openPage } from "./fixtures";
import { loadSeedContent } from "../../backend/scripts/seeds/index";

test("the full FAQ row toggles by keyboard and closes the previous question", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, "/");
  const faq = page.getByRole("region", { name: "Часто задаваемые вопросы" });
  const first = faq.locator("details").nth(0);
  const second = faq.locator("details").nth(1);
  await expect(first).toHaveAttribute("open", "");
  const question = second.locator("summary");
  expect((await question.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  await question.press("Enter");
  await expect(second).toHaveAttribute("open", "");
  await expect(first).not.toHaveAttribute("open", "");
  await question.press("Space");
  await expect(second).not.toHaveAttribute("open", "");
  await expect(question).toBeFocused();
});

test("clinic contacts precede the mobile map and consent still controls the embed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page, "/");
  const footer = page.getByRole("contentinfo");
  const address = footer.getByRole("link", { name: "Улица Айни, 45" });
  const consent = footer.getByRole("button", { name: "Разрешить и показать карту" });
  const map = footer.getByTitle("Яндекс Карта с двумя филиалами Family Dent в Душанбе");
  await expect(map).toHaveCount(0);
  expect((await address.boundingBox())!.y).toBeLessThan((await consent.boundingBox())!.y);
  await consent.click();
  await expect(map).toHaveCount(1);
});

test("the same service disclosure fills the side panel on desktop and follows its trigger on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPage(page, "/");
  const catalog = page.getByRole("region", { name: "Основные услуги клиники" });
  const trigger = catalog.getByRole("button", { expanded: false }).first();
  const serviceName = await trigger.textContent();
  const service = catalog.getByRole("button", { name: serviceName! });
  await service.press("Enter");
  const panel = catalog.getByRole("region", { name: serviceName! });
  await expect(panel).toBeVisible();
  await service.press("Enter");
  await expect(panel).toBeVisible();
  const desktopTrigger = (await service.boundingBox())!;
  expect((await panel.boundingBox())!.x).toBeGreaterThan(desktopTrigger.x + desktopTrigger.width);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => service.evaluate((trigger) => {
    const panelId = trigger.getAttribute("aria-controls");
    const panel = panelId && document.getElementById(panelId);
    if (!panel) return false;

    const triggerBounds = trigger.getBoundingClientRect();
    const panelBounds = panel.getBoundingClientRect();
    return panelBounds.height > 0 && panelBounds.top >= triggerBounds.bottom;
  }), { message: "the expanded panel follows its trigger in the mobile layout" }).toBe(true);
  await service.press("Space");
  await expect(panel).toBeHidden();
  await expect(service).toBeFocused();
});

test("booking contains keyboard focus, closes with Escape and restores its opener", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openPage(page, "/services");
  const opener = page
    .getByRole("button", { name: /Записаться на консультацию/ })
    .first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Ваше имя", { exact: false })).toBeVisible();
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    expect(
      await dialog.evaluate(
        (element) =>
          element.contains(document.activeElement) ||
          document.activeElement === document.body,
      ),
    ).toBe(true);
  }
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const submit = dialog.getByRole("button", {
    name: "Записаться на консультацию",
  });
  await submit.scrollIntoViewIfNeeded();
  const bounds = await dialog.boundingBox();
  const button = await submit.boundingBox();
  expect(button!.x + button!.width).toBeLessThanOrEqual(
    bounds!.x + bounds!.width,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("a doctor on the homepage opens their profile and carries the selection into booking", async ({
  page,
}) => {
  await openPage(page, "/");
  const modalButtons = page.getByRole("button", { name: /Подробнее о враче/ });
  const card = page.getByRole("article").filter({ has: modalButtons }).first();
  const trigger = card.getByRole("button", { name: /Подробнее о враче/ });
  const profileLink = card.getByRole("link");
  await expect(profileLink).toHaveAttribute("href", /^\/doctors\/[^/]+$/);
  const portrait = card.getByRole("img", { name: /^Врач / });
  await portrait.scrollIntoViewIfNeeded();
  const bounds = await portrait.boundingBox();
  if (!bounds) throw new Error("The doctor portrait is outside the viewport");
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  const profile = page.getByRole("dialog");
  await expect(profile).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(profile).toBeVisible();
  const name = await profile.locator("#doctor-profile-title").innerText();
  await profile.getByRole("button", { name: "Записаться к врачу" }).click();
  const booking = page.getByRole("dialog", { name: "Запись на приём" });
  await expect(booking).toBeVisible();
  await expect(booking.locator("select")).toHaveValue(name);
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const genericBooking = page
    .locator("header")
    .getByRole("button", { name: "Записаться", exact: true });
  await genericBooking.focus();
  await genericBooking.click();
  await expect(
    page.getByRole("dialog", { name: "Запись на приём" }).locator("select"),
  ).toHaveValue("");
});

test("the comparison slider handles Home and End without scrolling the document", async ({
  page,
}) => {
  await openPage(page, "/results");
  const slider = page.getByRole("slider").first();
  await slider.focus();
  await page.waitForTimeout(50);
  const top = await page.evaluate(() => scrollY);
  await page.keyboard.press("End");
  await expect(slider).toHaveAttribute("aria-valuenow", "100");
  expect(await page.evaluate(() => scrollY)).toBe(top);
  await page.keyboard.press("Home");
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  expect(await page.evaluate(() => scrollY)).toBe(top);
});

test("an unknown page offers a working route back to the homepage", async ({
  page,
}) => {
  await openPage(page, "/missing-page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Страница не найдена",
  );
  await page.getByRole("link", { name: "На главную", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test("an article shows loading until the request finishes", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/content/blogPosts", async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("/blog/kak-vybrat-viniry");
  await expect(page.getByRole("status")).toHaveText("Загрузка статьи…");
  await expect(
    page.getByText("Статья не найдена", { exact: true }),
  ).toHaveCount(0);
  release();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
    "Статья не найдена",
  );
});

test("desktop reviews remain scrollable and keyboard reachable without duplicate cards", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPage(page, "/");
  const region = page.getByRole("region", {
    name: "Отзывы пациентов на картах",
  });
  await region.focus();
  await page.keyboard.press("End");
  await expect
    .poll(() => region.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  const content = await loadSeedContent();
  await expect(region.locator("article")).toHaveCount(content.reviews.length);
});

test("API outage shows the unavailable notice without restoring seed data", async ({ page }) => {
  await page.route("**/api/content/**", route => route.abort());
  await openPage(page, "/doctors");
  await expect(page.getByText("Часть данных временно недоступна.", { exact: false })).toBeVisible();
  await expect(page.locator('main img[src*="/doctors/"]')).toHaveCount(0);
});

test("booking preserves contact details and resets context for each opener", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const fixtures = await loadSeedContent();
  const service = fixtures.services[0];
  const doctor = fixtures.doctors[0];
  await openPage(page, "/services/" + service.slug);
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  await page.getByRole("main").getByRole("button", { name: "Записаться", exact: true }).first().click();
  await expect(dialog.getByText(String(service.title), { exact: true })).toBeVisible();
  await dialog.locator('[name="name"]').fill("Fixture name");
  await dialog.locator('[name="phone"]').fill("+992000000000");
  await dialog.locator('[name="doctor"]').selectOption(String(doctor.name));
  await page.keyboard.press("Escape");

  await page.locator("header").getByRole("button", { name: "Записаться", exact: true }).click();
  await expect(dialog.locator('[name="name"]')).toHaveValue("Fixture name");
  await expect(dialog.locator('[name="phone"]')).toHaveValue("+992000000000");
  await expect(dialog.locator('[name="doctor"]')).toHaveValue("");
  await expect(dialog.getByText(String(service.title), { exact: true })).toHaveCount(0);
});

test("Escape in the desktop dropdown restores focus to its trigger", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openPage(page, "/services");
  const header = page.locator("header");
  const trigger = header.getByRole("button", { name: "Ещё", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(header.getByRole("link", { name: "Отзывы", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
});
