import { createHash } from "node:crypto";
import type { Page, Locator } from "@playwright/test";
import { applicationAttemptStartedAt, clinicDate, isClocklessApplicationKey } from "@familydent/contracts/applications";
import { servicesData } from "../../backend/scripts/seeds/services";
import { getDoctors } from "../../backend/scripts/seeds/doctors";
import { test, expect, openPage } from "./fixtures";

test.use({ timezoneId: "America/Los_Angeles" });

test.beforeEach(async ({ context }, testInfo) => {
  // Distinct fixture clients behind the explicitly trusted loopback test proxy.
  const [third, fourth] = createHash("sha256").update(testInfo.testId).digest();
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": `198.18.${third}.${fourth}` });
});

const accepted = {
  status: 201,
  json: { ok: true, id: "0123456789abcdef01234567", status: "new", delivery: "pending_configuration" },
};
const retryButton = (form: Locator) => form.getByRole("button", { name: "Повторить предыдущую заявку" });
async function applicationState(page: Page, collection: string, id: string) {
  const response = await page.request.get(`/__test/applications/${collection}/${id}`);
  expect(response.ok()).toBe(true);
  return response.json();
}

async function browserStorage(page: Page) {
  return page.evaluate(() => ({
    session: Object.fromEntries(Object.entries(sessionStorage)),
    local: Object.fromEntries(Object.entries(localStorage)),
  }));
}

test("booking replays a lost committed receipt in the same page and after reload without an account", async ({ page }, testInfo) => {
  const authRequests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/auth/")) authRequests.push(request.url());
  });
  const patient = { name: `Isolated booking ${testInfo.testId}`, phone: "+992000000008" };

  const keys: string[] = [];
  const receipts: string[] = [];
  await page.route("**/api/bookings", async route => {
    keys.push(route.request().headers()["idempotency-key"]);
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    receipts.push((await response.json()).id);
    if (receipts.length <= 2) await route.abort("failed");
    else await route.fulfill({ response });
  });
  // Existing homepage form is available on desktop and mobile without changing navigation.
  await openPage(page, "/");
  const form = page.locator("#booking form");
  const name = form.getByLabel("Ваше имя", { exact: false });
  const phone = form.getByLabel(/телефона/i);
  await name.fill(patient.name);
  await phone.fill(patient.phone);
  const date = form.getByLabel("Желаемая дата визита");
  const preferredDate = clinicDate(new Date(Date.now() + 2 * 86_400_000));
  await date.fill(preferredDate);
  await form.getByRole("button", { name: /Записаться/ }).click();
  await expect(form.getByText("Не удалось отправить заявку.", { exact: false })).toBeVisible();
  await expect(page.getByText("Заявка принята!", { exact: true })).toHaveCount(0);
  await retryButton(form).click();
  await expect.poll(() => receipts.length).toBe(2);
  await expect(retryButton(form)).toBeEnabled();
  const saved = await browserStorage(page);
  const pending = JSON.parse(Object.values(saved.session)[0]);
  expect(Object.keys(pending).sort()).toEqual(["key", "kind", "startedAt", "version"]);
  expect(pending.key).toBe(keys[0]);
  expect(JSON.stringify(saved)).not.toContain(patient.name);
  expect(JSON.stringify(saved)).not.toContain(patient.phone);
  expect(JSON.stringify(saved)).not.toContain(preferredDate);

  // A device clock jump must not invalidate an attempt that the API can still replay.
  await page.clock.setFixedTime(new Date(Date.parse(`${preferredDate}T19:00:00Z`) + 1_000));
  await page.reload();
  await expect(form.getByText("Результат предыдущей отправки неизвестен.", { exact: false })).toBeVisible();
  expect(receipts).toHaveLength(2);
  await expect(name).toHaveValue("");
  await expect(phone).toHaveValue("");
  await name.fill(patient.name);
  await phone.fill(patient.phone);
  await date.fill(preferredDate);
  await retryButton(form).click();
  await expect(page.locator("#booking").getByText("Заявка успешно отправлена!")).toBeVisible();
  expect(receipts).toHaveLength(3);
  expect(keys[0]).toBeTruthy();
  expect(new Set(keys).size).toBe(1);
  expect(new Set(receipts).size).toBe(1);
  expect(await applicationState(page, "bookings", receipts[0])).toMatchObject({ applications: 1, outbox: 1 });
  expect((await browserStorage(page)).session).toEqual({});
  expect(authRequests).toEqual([]);
});

for (const failure of ["blocked", "quota"]) {
  test(`sessionStorage ${failure} allows a first booking and shows the in-tab retry limit`, async ({ page }, testInfo) => {
    if (failure === "quota") {
      await page.clock.setFixedTime(new Date("2099-01-01T12:00:00Z"));
      await page.route("**/api/health/live", route => route.abort("failed"));
    }
    await page.addInitScript(mode => {
      if (mode === "blocked") {
        Object.defineProperty(window, "sessionStorage", {
          get() { throw new DOMException("Storage blocked", "SecurityError"); },
        });
        return;
      }
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        if (this === window.sessionStorage && key === "familydent:application:booking")
          throw new DOMException("Storage full", "QuotaExceededError");
        setItem.call(this, key, value);
      };
    }, failure);
    const keys: string[] = [];
    const ids: string[] = [];
    await page.route("**/api/bookings", async route => {
      keys.push(route.request().headers()["idempotency-key"]);
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      ids.push((await response.json()).id);
      if (ids.length === 1) await route.abort("failed");
      else await route.fulfill({ response });
    });
    await openPage(page, "/");
    const form = page.locator("#booking form");
    await form.getByLabel("Ваше имя", { exact: false }).fill(`Memory fixture ${testInfo.testId}`);
    await form.getByLabel(/телефона/i).fill("+992000000029");
    if (failure === "blocked") {
      await expect(form.getByText(/Повтор возможен только до обновления/)).toBeVisible();
      await form.getByRole("button", { name: "Отправить новую заявку" }).click();
    } else {
      await form.getByRole("button", { name: /Записаться/ }).click();
    }
    await expect(form.getByText(/Ключ заявки хранится только в памяти этой вкладки/)).toBeVisible();
    await expect(retryButton(form)).toBeEnabled();
    if (failure === "quota") expect((await browserStorage(page)).session).toEqual({});
    await retryButton(form).click();
    await expect(page.locator("#booking").getByText("Заявка успешно отправлена!")).toBeVisible();
    if (failure === "quota") expect(keys[0]).toMatch(/^fd0_[a-f0-9]{32}$/);
    else expect(keys[0]).toBeTruthy();
    expect(keys).toEqual([keys[0], keys[0]]);
    expect(ids).toEqual([ids[0], ids[0]]);
    expect(await applicationState(page, "bookings", ids[0])).toMatchObject({ applications: 1, outbox: 1 });
  });
}

test("tourism replays after reload and keeps a committed attempt through a conflict", async ({ page }, testInfo) => {
  const authRequests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/auth/")) authRequests.push(request.url());
  });
  const patient = { name: `Isolated tourism ${testInfo.testId}`, email: "patient@example.test", message: "Private fixture comment" };
  const keys: string[] = [];
  const receipts: string[] = [];
  await page.route("**/api/tourism-consultations", async route => {
    keys.push(route.request().headers()["idempotency-key"]);
    const response = await route.fetch();
    if (keys.length === 2) {
      expect(response.status()).toBe(409);
      expect((await response.json()).code).toBe("IDEMPOTENCY_CONFLICT");
    } else {
      expect(response.status()).toBe(201);
      receipts.push((await response.json()).id);
    }
    if (keys.length === 1) await route.abort("failed");
    else await route.fulfill({ response });
  });
  await openPage(page, "/tourism");
  const tourism = page.getByRole("form", { name: "Заявка на консультацию" });
  const fill = async (name: string) => {
    await tourism.locator('[name="name"]').fill(name);
    await tourism.locator('[name="email"]').fill(patient.email);
    await tourism.locator('[name="phone"]').fill("+992000000008");
    await tourism.locator('[name="country"]').fill("Fixture country");
    await tourism.locator('[name="service"]').selectOption("therapy");
    await tourism.locator('[name="message"]').fill(patient.message);
  };
  await fill(patient.name);
  await tourism.getByRole("button", { name: /Отправить запрос/ }).click();
  await expect(tourism.getByText("Не удалось отправить запрос.", { exact: false })).toBeVisible();
  const pendingStorage = async () => {
    const storage = await browserStorage(page);
    const serialized = JSON.stringify(storage);
    for (const value of [...Object.values(patient), "+992000000008", "Fixture country", "therapy"])
      expect(serialized).not.toContain(value);
    const entry = "familydent:application:tourism_consultation";
    expect(Object.keys(storage.session)).toEqual([entry]);
    return { attempt: JSON.parse(storage.session[entry]), local: storage.local };
  };
  const saved = await pendingStorage();
  expect(keys[0]).toBeTruthy();
  expect(saved.attempt).toStrictEqual({
    version: 1,
    kind: "tourism_consultation",
    key: keys[0],
    startedAt: isClocklessApplicationKey(keys[0]) ? null : applicationAttemptStartedAt(keys[0]),
  });
  await page.reload();
  await expect(retryButton(tourism)).toBeVisible();
  expect(keys).toHaveLength(1);
  await expect(tourism.locator('[name="name"]')).toHaveValue("");
  await fill(`${patient.name} changed`);
  await retryButton(tourism).click();
  await expect(tourism.getByText("Ключ повторного запроса уже использован для других данных", { exact: false })).toBeVisible();
  expect(await pendingStorage()).toStrictEqual(saved);
  await fill(patient.name);
  await retryButton(tourism).click();
  await expect(tourism.getByRole("status")).toContainText("Запрос принят.");
  expect(new Set(keys).size).toBe(1);
  expect(keys).toHaveLength(3);
  expect(receipts).toHaveLength(2);
  expect(receipts[0]).toBe(receipts[1]);
  expect(await applicationState(page, "tourism_consultations", receipts[0])).toMatchObject({ applications: 1, outbox: 1 });
  expect((await browserStorage(page)).session).toEqual({});
  expect(authRequests).toEqual([]);
});

test("unavailable API and HTML responses cannot report a successful booking", async ({ page }) => {
  await openPage(page, "/services");
  await page.getByRole("button", { name: /Записаться на консультацию/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  await dialog.getByLabel("Ваше имя", { exact: false }).fill("Isolated failure fixture");
  await dialog.getByLabel(/телефона/i).fill("+992000000009");
  const keys: string[] = [];
  await page.route("**/api/bookings", route => {
    keys.push(route.request().headers()["idempotency-key"]);
    return route.fulfill(keys.length === 1
      ? { status: 503, json: { error: "Unavailable" } }
      : { status: 200, contentType: "text/html", body: "<!doctype html><title>SPA</title>" });
  });
  for (const html of [false, true]) {
    const submit = html ? retryButton(dialog) : dialog.getByRole("button", { name: /Записаться/ });
    await submit.click();
    await expect.poll(() => keys.length).toBe(html ? 2 : 1);
    await expect(dialog.getByText(html ? /Некорректный ответ/ : /Сервис временно недоступен/)).toBeVisible();
    expect(keys.at(-1)).toBe(keys[0]);
    await expect(dialog.getByText("Заявка принята!", { exact: true })).toHaveCount(0);
    await expect(dialog.getByLabel("Ваше имя", { exact: false })).toHaveValue("Isolated failure fixture");
  }
});

test("booking from a service keeps the draft on close and focuses the invalid field", async ({ page }) => {
  await openPage(page, "/services/therapy");
  const title = await page.locator("main h1").innerText();
  const opener = page.locator("main").getByRole("button", { name: /^Записаться/ }).first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  const name = dialog.getByLabel("Ваше имя", { exact: false });
  const phone = dialog.getByLabel(/телефона/i);
  const submit = dialog.getByRole("button", { name: /Записаться/ });
  await expect(dialog.getByText(title, { exact: true })).toBeVisible();
  await name.fill("Fixture from service");
  await phone.fill("+ (---)");
  await submit.click();
  await expect(phone).toBeFocused();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(name).toHaveValue("Fixture from service");
  let requests = 0;
  await page.route("**/api/bookings", async route => {
    requests++;
    expect(route.request().postDataJSON().service).toBe(title);
    await route.fulfill(accepted);
  });
  await phone.fill("+992000000013");
  await submit.click();
  await expect(dialog.getByText("Заявка принята!")).toBeVisible();
  expect(requests).toBe(1);
  await page.keyboard.press("Escape");
  await opener.click();
  await expect(name).toHaveValue("");
});

test("tourism dialog focuses an invalid field and keeps a draft after closing", async ({ page }) => {
  await openPage(page, "/tourism");
  const opener = page.getByRole("button", { name: /Обсудить направление/ }).first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Расскажите о задаче" });
  const name = dialog.getByLabel("Ваше имя", { exact: false });
  const email = dialog.getByLabel("Email", { exact: false });
  const comment = dialog.getByLabel("Комментарий", { exact: false });
  await name.fill("Tourism fixture");
  await email.fill("invalid");
  await comment.fill("Keep this draft");
  await dialog.getByRole("button", { name: /Отправить запрос/ }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(name).toHaveValue("Tourism fixture");
  await expect(comment).toHaveValue("Keep this draft");
});

test("booking from the homepage carries the selected service through to MongoDB", async ({ page }, testInfo) => {
  await openPage(page, "/");
  const catalog = page.getByRole("region", { name: "Основные услуги клиники" });
  const title = "Детская стоматология";
  const trigger = catalog.getByRole("button", { name: title });
  const mobile = testInfo.project.name === "mobile";
  if (mobile) await trigger.tap();
  else await trigger.click();
  const preview = catalog.getByRole("region", { name: title });
  await expect(preview.getByRole("link", { name: "Подробнее", includeHidden: true }))
    .toHaveAttribute("href", "/services/pediatric");
  await expect(catalog.getByRole("link", { name: "Все услуги" })).toHaveAttribute("href", "/services");
  const opener = preview.getByRole("button", { name: /Записаться/ });
  if (mobile) await opener.tap();
  else {
    await opener.scrollIntoViewIfNeeded();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await opener.click();
  }
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  await expect(dialog.getByText(title, { exact: true })).toBeVisible();
  await dialog.getByLabel("Ваше имя", { exact: false }).fill(`Isolated homepage service ${testInfo.testId}`);
  await dialog.getByLabel(/телефона/i).fill("+992000000014");
  const request = page.waitForRequest(request =>
    request.method() === "POST" && new URL(request.url()).pathname === "/api/bookings");
  const response = page.waitForResponse(response =>
    response.request().method() === "POST" && new URL(response.url()).pathname === "/api/bookings");
  const submit = dialog.getByRole("button", { name: /Записаться/ });
  if (mobile) await submit.tap();
  else await submit.click();
  expect((await request).postDataJSON().service).toBe(title);
  await expect(dialog.getByText("Заявка принята!")).toBeVisible();
  const receipt = await (await response).json();
  expect(await applicationState(page, "bookings", receipt.id)).toMatchObject({ applications: 1, outbox: 1, service: title });
  const close = dialog.getByRole("button", { name: "Отлично" });
  if (mobile) await close.tap();
  else await close.click();
  await expect(dialog).toBeHidden();
  if (!mobile) {
    await expect(opener).toBeFocused();
    await preview.getByRole("link", { name: "Подробнее" }).click();
    await expect(page).toHaveURL(/\/services\/pediatric$/);
    await expect(page.locator("main h1")).toHaveText(title);
  }
});

test("a long published title stays visible while booking uses its short name", async ({ page }) => {
  const service = { ...servicesData[0], title: "Я".repeat(121) };
  await page.route("**/api/content/services", route => route.fulfill({ json: { data: [service] } }));
  await page.route("**/api/bookings", route => route.fulfill(accepted));
  await openPage(page, "/");
  const panel = page.getByRole("region", { name: service.title, exact: true });
  await panel.getByRole("button", { name: /Записаться/ }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  await expect(dialog.getByText(service.title, { exact: true })).toBeVisible();
  await dialog.getByLabel("Ваше имя", { exact: false }).fill("Long title fixture");
  await dialog.getByLabel(/телефона/i).fill("+992000000029");
  const post = page.waitForRequest("**/api/bookings");
  await dialog.getByRole("button", { name: /Записаться/ }).press("Enter");
  await expect(dialog.getByText("Заявка принята!")).toBeVisible();
  expect((await post).postDataJSON().service).toBe(service.shortTitle);
});

test("each homepage service has the matching preview and detail route", async ({ page }, testInfo) => {
  await openPage(page, "/");
  const catalog = page.getByRole("region", { name: "Основные услуги клиники" });
  const mobile = testInfo.project.name === "mobile";
  if (!mobile) {
    await catalog.getByRole("button", { name: servicesData[1].title }).hover();
    await expect(catalog.getByRole("region", { name: servicesData[1].title })).toBeVisible();
  }
  for (const service of servicesData) {
    const trigger = catalog.getByRole("button", { name: service.title, exact: true });
    if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.press("Enter");
    const panel = catalog.getByRole("region", { name: service.title, exact: true });
    await expect(panel).toBeVisible();
    const details = panel.getByRole("link", { name: "Подробнее", includeHidden: true });
    await expect(details).toHaveAttribute("href", `/services/${service.slug}`);
    if (mobile) await expect(details).toBeHidden();
    else {
      await expect(details).toBeVisible();
      await expect(panel.getByRole("heading")).toHaveText(service.title);
    }
  }
});

test("keyboard booking preserves the draft and replaces the previous service", async ({ page }) => {
  await openPage(page, "/");
  const catalog = page.getByRole("region", { name: "Основные услуги клиники" });
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  const patient = dialog.getByLabel("Ваше имя", { exact: false });
  const [first, second] = servicesData;
  const firstOpener = catalog.getByRole("region", { name: first.title }).getByRole("button", { name: /Записаться/ });
  await firstOpener.press("Enter");
  await expect(dialog.getByText(first.title, { exact: true })).toBeVisible();
  await patient.fill("Shared draft fixture");
  await page.keyboard.press("Escape");
  await expect(firstOpener).toBeFocused();
  await catalog.getByRole("button", { name: second.title }).press("Enter");
  const opener = catalog.getByRole("region", { name: second.title }).getByRole("button", { name: /Записаться/ });
  await opener.press("Enter");
  await expect(patient).toHaveValue("Shared draft fixture");
  await expect(dialog.getByText(first.title, { exact: true })).toHaveCount(0);
  await expect(dialog.getByText(second.title, { exact: true })).toBeVisible();
  await dialog.getByLabel(/телефона/i).fill("+992000000021");
  const services: string[] = [];
  await page.route("**/api/bookings", route => {
    services.push(route.request().postDataJSON().service);
    return route.fulfill(accepted);
  });
  await dialog.getByRole("button", { name: /Записаться/ }).press("Enter");
  await expect(dialog.getByText("Заявка принята!")).toBeVisible();
  expect(services).toEqual([second.title]);
  await dialog.getByRole("button", { name: "Отлично" }).press("Enter");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("general booking clears service context after an explicit selection", async ({ page }) => {
  await openPage(page, "/");
  const catalog = page.getByRole("region", { name: "Основные услуги клиники" });
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  const title = servicesData[0].title;
  await catalog.getByRole("region", { name: title }).getByRole("button", { name: /Записаться/ }).press("Enter");
  await expect(dialog.getByText(title, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await catalog.getByRole("link", { name: "Все услуги" }).click();
  await expect(page).toHaveURL(/\/services$/);
  await page.locator("main").getByRole("button", { name: /Записаться на консультацию/ }).first().click();
  await expect(dialog.getByText(title, { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Ваше имя", { exact: false }).fill("General booking fixture");
  await dialog.getByLabel(/телефона/i).fill("+992000000022");
  await page.route("**/api/bookings", route => route.fulfill(accepted));
  const post = page.waitForRequest("**/api/bookings");
  await dialog.getByRole("button", { name: /Записаться/ }).click();
  expect((await post).postDataJSON().service).toBeUndefined();
  await expect(dialog.getByText("Заявка принята!")).toBeVisible();
});

test("doctor booking submits the selected doctor without a service", async ({ page }) => {
  const [doctor] = await getDoctors();
  await openPage(page, `/doctors/${doctor.slug}`);
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  await page.locator("main").getByRole("button", { name: /^Записаться/ }).first().click();
  await expect(dialog.getByLabel("Врач (необязательно)")).toHaveValue(doctor.name);
  await dialog.getByLabel("Ваше имя", { exact: false }).fill("Doctor booking fixture");
  await dialog.getByLabel(/телефона/i).fill("+992000000023");
  await page.route("**/api/bookings", route => route.fulfill(accepted));
  const post = page.waitForRequest("**/api/bookings");
  await dialog.getByRole("button", { name: /Записаться/ }).click();
  const data = (await post).postDataJSON();
  expect(data.doctor).toBe(doctor.name);
  expect(data.service).toBeUndefined();
  await expect(dialog.getByText("Заявка принята!")).toBeVisible();
});

test("a request lost before commit is recovered with the same key and success clears it", async ({ page }, testInfo) => {
  const keys: string[] = [];
  const receipts: string[] = [];
  await page.route("**/api/tourism-consultations", async route => {
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length === 1) return route.abort("failed");
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    receipts.push((await response.json()).id);
    await route.fulfill({ response });
  });
  await openPage(page, "/tourism");
  const opener = page.getByRole("button", { name: /Обсудить направление/ }).first();
  const dialog = page.getByRole("dialog", { name: "Расскажите о задаче" });
  const form = dialog.getByRole("form");
  const fill = async (suffix: string) => {
    await form.getByLabel("Ваше имя", { exact: false }).fill(`Tourism pre-commit ${testInfo.testId} ${suffix}`);
    await form.getByLabel("Email", { exact: false }).fill("fixture@example.test");
    await form.getByLabel(/телефона/i).fill("+992000000024");
    await form.getByLabel("Страна", { exact: false }).fill("Fixture country");
    await form.getByLabel("Направление", { exact: false }).selectOption("therapy");
  };
  await opener.click();
  await fill("first");
  await form.getByRole("button", { name: /Отправить запрос/ }).click();
  await expect(form.getByText("Не удалось отправить запрос.", { exact: false })).toBeVisible();
  await page.reload();
  await opener.click();
  await expect(retryButton(form)).toBeVisible();
  await fill("first");
  await retryButton(form).click();
  await expect(form.getByRole("status")).toContainText("Запрос принят.");
  expect(keys[0]).toBe(keys[1]);
  expect(await applicationState(page, "tourism_consultations", receipts[0])).toMatchObject({ applications: 1, outbox: 1 });
  expect((await browserStorage(page)).session).toEqual({});
  await fill("second");
  await form.getByRole("button", { name: /Отправить запрос/ }).click();
  await expect(form.getByLabel("Ваше имя", { exact: false })).toHaveValue("");
  expect(keys[2]).not.toBe(keys[1]);
  expect(receipts[1]).not.toBe(receipts[0]);
});

test("starting a new booking requires explicitly closing the previous attempt", async ({ page }, testInfo) => {
  const keys: string[] = [];
  const receipts: string[] = [];
  await page.route("**/api/bookings", async route => {
    keys.push(route.request().headers()["idempotency-key"]);
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    receipts.push((await response.json()).id);
    if (keys.length === 1) await route.abort("failed");
    else await route.fulfill({ response });
  });
  await openPage(page, "/services");
  const opener = page.locator("main").getByRole("button", { name: /Записаться на консультацию/ }).first();
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  const patient = dialog.getByLabel("Ваше имя", { exact: false });
  await opener.click();
  await patient.fill(`Pending booking ${testInfo.testId}`);
  await dialog.getByLabel(/телефона/i).fill("+992000000025");
  await dialog.getByRole("button", { name: /Записаться/ }).click();
  await expect(dialog.getByText("Не удалось отправить заявку.", { exact: false })).toBeVisible();
  const saved = await browserStorage(page);
  await patient.fill(`New booking ${testInfo.testId}`);
  await retryButton(dialog).click();
  await expect(dialog.getByText("Данные изменились.", { exact: false })).toBeVisible();
  expect(keys).toHaveLength(1);
  expect(await browserStorage(page)).toEqual(saved);
  await dialog.getByRole("button", { name: "Закрыть предыдущую попытку и начать новую" }).click();
  expect((await browserStorage(page)).session).toEqual({});
  expect(keys).toHaveLength(1);
  await dialog.getByRole("button", { name: /Записаться/ }).click();
  await expect(dialog.getByText("Заявка принята!")).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).not.toBe(keys[1]);
  expect(receipts[0]).not.toBe(receipts[1]);
});

test("the homepage refreshes the date minimum at Dushanbe midnight and focuses yesterday", async ({ page }) => {
  let serverTime = new Date("2032-02-29T18:59:59Z");
  await page.clock.setFixedTime(new Date("2099-01-01T00:00:00Z"));
  await page.route("**/api/health/live", route => route.fulfill({
    status: 200, headers: { Date: serverTime.toUTCString() },
  }));
  await openPage(page, "/");
  const form = page.locator("#booking form");
  const date = form.getByLabel("Желаемая дата визита");
  await expect(date).toHaveAttribute("min", "2032-02-29");
  await form.getByLabel("Ваше имя", { exact: false }).fill("Date fixture");
  await form.getByLabel(/телефона/i).fill("+992000000026");
  await date.fill("2032-02-29");
  serverTime = new Date("2032-02-29T19:00:00Z");
  const posts: Record<string, unknown>[] = [];
  await page.route("**/api/bookings", route => {
    posts.push(route.request().postDataJSON());
    return route.fulfill(accepted);
  });
  await form.getByRole("button", { name: /Записаться/ }).click();
  await expect(date).toBeFocused();
  await expect(date).toHaveAttribute("aria-invalid", "true");
  await expect(date).toHaveAttribute("min", "2032-03-01");
  await expect(form.getByText("Выберите сегодняшнюю или будущую дату по времени Душанбе.")).toBeVisible();
  expect(posts).toHaveLength(0);
  await date.fill("");
  await form.getByRole("button", { name: /Записаться/ }).click();
  await expect(page.locator("#booking").getByText("Заявка успешно отправлена!")).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(posts[0].preferredDate).toBeUndefined();
});
