import { test, expect, openPage } from "./fixtures";

test.beforeEach(async ({ context }, testInfo) => {
  // Distinct fixture clients behind the explicitly trusted loopback test proxy.
  const index = ["chromium", "firefox", "webkit", "mobile"].indexOf(testInfo.project.name);
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": `192.0.2.${index + 1}` });
});

test("same-origin public forms retry a lost receipt without consulting an account", async ({ page }) => {
  const authRequests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/auth/")) authRequests.push(request.url());
  });
  const patient = { name: "Isolated browser fixture", email: "patient@example.test" };

  // Forward the first mutation to the real isolated API, then lose only its response.
  const keys: string[] = [];
  const receipts: string[] = [];
  await page.route("**/api/bookings", async route => {
    keys.push(route.request().headers()["idempotency-key"]);
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    receipts.push((await response.json()).id);
    if (receipts.length === 1) await route.abort("failed");
    else await route.fulfill({ response });
  });
  // Existing homepage form is available on desktop and mobile without changing navigation.
  await openPage(page, "/");
  const form = page.locator("#booking form");
  await form.getByLabel("Ваше имя", { exact: false }).fill(patient.name);
  await form.getByLabel(/телефона/i).fill("+992000000008");
  await form.getByRole("button", { name: /Записаться/ }).click();
  await expect(form.getByText("Не удалось отправить заявку.", { exact: false })).toBeVisible();
  await expect(page.getByText("Заявка принята!", { exact: true })).toHaveCount(0);
  await form.getByRole("button", { name: /Записаться/ }).click();
  await expect(page.locator("#booking").getByText("Заявка успешно отправлена!")).toBeVisible();
  await expect.poll(() => receipts.length).toBe(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[0]).toBe(keys[1]);
  expect(receipts[0]).toBe(receipts[1]);

  await openPage(page, "/tourism");
  const tourism = page.getByRole("form", { name: "Заявка на консультацию" });
  await tourism.locator('[name="name"]').fill(patient.name);
  await tourism.locator('[name="email"]').fill(patient.email);
  await tourism.locator('[name="phone"]').fill("+992000000008");
  await tourism.locator('[name="country"]').fill("Fixture country");
  await tourism.locator('[name="service"]').selectOption({ index: 1 });
  await tourism.getByRole("button", { name: /Отправить запрос/ }).click();
  await expect(tourism.getByRole("status")).toContainText("Запрос принят.");

  expect(authRequests).toEqual([]);
});

test("unavailable API and HTML responses cannot report a successful booking", async ({ page }) => {
  await openPage(page, "/services");
  await page.getByRole("button", { name: /Записаться на консультацию/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Запись на приём" });
  await dialog.getByLabel("Ваше имя", { exact: false }).fill("Isolated failure fixture");
  await dialog.getByLabel(/телефона/i).fill("+992000000009");
  for (const html of [false, true]) {
    await page.route("**/api/bookings", route => route.fulfill({ status: html ? 200 : 503,
      contentType: html ? "text/html" : "application/json", body: html ? "<!doctype html><title>SPA</title>" : JSON.stringify({ error: "Unavailable" }) }));
    await dialog.getByRole("button", { name: /Записаться/ }).click();
    await expect(dialog.getByText("Не удалось отправить заявку.", { exact: false })).toBeVisible();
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
    await route.fulfill({ json: { ok: true, id: "fixture-receipt" } });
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
