import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium, expect, type Route } from "@playwright/test";
import express from "express";

const exec = promisify(execFile);
const official = "https://clinic.example";
const doctors = ["first", "second"].map(label => ({
  id: label,
  slug: label,
  name: "Fixture doctor " + label,
  specialty: "Fixture specialty",
  bio: ["Biography for " + label],
  education: [],
  specialties: [],
  image: "/images/doctor-fixture.webp",
}));
const content: Record<string, object[]> = {
  doctors,
  services: [{
    id: "service", slug: "service", title: "Fixture service", shortTitle: "Service",
    category: "Fixture", description: "Published service description", priceFrom: "",
    image: "/images/service-fixture.webp",
  }],
  blogPosts: [{
    id: "article", slug: "article", title: "Fixture article", category: "Fixture",
    excerpt: "Published article excerpt", content: "Published article body",
    date: "2026-06-05", author: "Fixture author", image: "/images/article-fixture.webp",
  }],
  faq: [{ id: "faq-1", question: "Fixture question", answer: "Published FAQ answer" }],
};

let directory: string;
let origin: string;
let server: Server | undefined;
let apiUnavailable = false;

function build(outDir: string) {
  return exec(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", outDir], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    env: {
      ...process.env,
      NETLIFY: "true",
      CONTEXT: "production",
      SEO_API_URL: origin,
      VITE_API_URL: "https://api.clinic.example",
      VITE_SITE_URL: official,
      VITE_SEO_INDEX: "true",
      VITE_MEDIA_BASE_URL: "https://media.clinic.example",
    },
    timeout: 90_000,
  });
}

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "familydent-seo-"));
  const app = express();
  app.get("/api/content/:collection", (request, response) => {
    const key = request.params.collection;
    if (apiUnavailable && key === "blogPosts") {
      response.sendStatus(503);
      return;
    }
    response.json({ data: content[key] ?? [] });
  });
  app.use(express.static(join(directory, "dist")));
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
  await build(join(directory, "dist"));
});

after(async () => {
  if (server?.listening) await new Promise<void>((resolve, reject) => {
    server!.close(error => error ? reject(error) : resolve());
  });
  if (directory) await rm(directory, { recursive: true, force: true });
});

test("production SEO build includes published HTML, canonical routes and sitemap, and fails on API errors", async () => {
  const dist = join(directory, "dist");
  function file(name: string) { return readFile(join(dist, name), "utf8"); }

  for (const [route, heading, body, schema] of [
    ["/doctors/first", doctors[0].name, doctors[0].bio[0], "Person"],
    ["/doctors/second", doctors[1].name, doctors[1].bio[0], "Person"],
    ["/services/service", "Fixture service", "Published service description", "Service"],
    ["/blog/article", "Fixture article", "Published article body", "BlogPosting"],
  ]) {
    const html = await file("." + route + "/index.html");
    const main = html.match(/<main\b[^>]*>[\s\S]*?<\/main>/)?.[0];
    assert.ok(main?.includes(heading) && main.includes(body));
    assert.match(main, /<h1\b/);
    assert.doesNotMatch(main, /<script\b|<template\b/);
    assert.ok(html.includes('rel="canonical" href="' + official + route + '"'));
    assert.ok(html.includes('property="og:title"') && html.includes('"@type":"' + schema + '"'));
    assert.ok(html.includes('"@type":"BreadcrumbList"'));
  }

  const home = await file("index.html");
  assert.match(home.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "", /Published FAQ answer/);
  const doctorsIndex = await file("doctors/index.html");
  for (const doctor of doctors)
    assert.ok(doctorsIndex.includes('href="/doctors/' + doctor.slug + '"'));
  const sitemap = await file("sitemap.xml");
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url);
  assert.deepEqual(urls.sort(), [
    "/", "/about", "/blog", "/blog/article", "/contacts", "/doctors", "/doctors/first",
    "/doctors/second", "/results", "/reviews", "/services", "/services/service", "/tourism",
  ].map(route => official + route));
  assert.match(await file("404.html"), /noindex,follow/);
  assert.doesNotMatch(await file("_redirects"), /:slug|detail\.html/);
  await assert.rejects(file("doctors/unknown/index.html"), { code: "ENOENT" });

  apiUnavailable = true;
  try {
    await assert.rejects(build(join(directory, "failed")), { stderr: /blogPosts \(HTTP 503\)/ });
    await assert.rejects(readFile(join(directory, "failed", "sitemap.xml")), { code: "ENOENT" });
  } finally {
    apiUnavailable = false;
  }
});

test("browser keeps the entry snapshot offline and waits for live data during SPA navigation", { timeout: 30_000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route("**/*", route => new URL(route.request().url()).origin === origin
      ? route.fallback()
      : route.abort());
    let response: "offline" | "pending" | "empty" = "offline";
    let pending: Route | undefined;
    async function pendingRequest() {
      await expect.poll(() => pending?.request().url()).toBe(origin + "/api/content/doctors");
      const route = pending!;
      pending = undefined;
      return route;
    }
    await page.route("**/api/content/doctors", route => {
      if (response === "offline") return route.abort("failed");
      if (response === "empty") return route.fulfill({ json: { data: [] } });
      pending = route;
    });

    await page.goto(origin + "/doctors/");
    const main = page.getByRole("main");
    const unavailable = page.getByText("Часть данных временно недоступна.", { exact: false });
    await expect(unavailable).toBeVisible();
    for (const doctor of doctors)
      await expect(main.getByRole("link", { name: doctor.name })).toBeVisible();

    await page.goto(origin + "/doctors/first/");
    await expect(unavailable).toBeVisible();
    await expect(page.getByRole("heading", { name: doctors[0].name })).toBeVisible();

    response = "pending";
    // Same React route with another slug, without creating a new HTML document.
    await page.evaluate(() => {
      history.pushState(null, "", "/doctors/second");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    const detail = await pendingRequest();
    await expect(page.getByText("Загрузка профиля…")).toBeVisible();
    await expect(page.getByText("Врач не найден")).toHaveCount(0);
    await detail.fulfill({ json: { data: doctors } });
    await expect(page.getByRole("heading", { name: doctors[1].name })).toBeVisible();

    await page.getByRole("link", { name: "Все врачи", exact: true }).click();
    const catalog = await pendingRequest();
    await expect(main.getByText("Загрузка списка врачей…")).toBeVisible();
    await expect(main.getByText("По выбранным фильтрам специалисты не найдены.")).toHaveCount(0);
    for (const doctor of doctors)
      await expect(main.getByRole("link", { name: doctor.name })).toHaveCount(0);
    await catalog.fulfill({ json: { data: doctors } });
    for (const doctor of doctors)
      await expect(main.getByRole("link", { name: doctor.name })).toBeVisible();

    response = "empty";
    await page.goto(origin + "/doctors/first/");
    await expect(page.getByRole("heading", { name: "Врач не найден" })).toBeVisible();
    await expect(page.getByRole("heading", { name: doctors[0].name })).toHaveCount(0);
  } finally {
    await browser.close();
  }
});
