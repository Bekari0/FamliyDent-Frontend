import { contentDefinitions } from "../backend/src/database/schema";
import type { PublishedContent, PublicCollections } from "../src/lib/published-content";

type Collection = keyof PublicCollections;

const pageCollections: Record<string, readonly Collection[]> = {
  "/": ["doctors", "services", "metrics", "faq", "reviews", "treatmentCases"],
  "/doctors": ["doctors"],
  "/services": ["services"],
  "/pricing": ["services"],
  "/blog": ["blogPosts"],
  "/reviews": ["reviews"],
  "/about": ["clinicSpaces"],
  "/results": ["treatmentCases"],
  "/tourism": ["services", "tourismComparison", "tourismPackages", "tourismPlaces", "tourismRoadmap"],
};

export function collectionsForPage(route: string): readonly Collection[] {
  return pageCollections[route] ?? pageCollections["/" + route.split("/")[1]] ?? [];
}

const collections = [...new Set(Object.values(pageCollections).flat())];
const requiredCollections = new Set<Collection>(["doctors", "services"]);
const dynamicCollections = new Set<Collection>(["doctors", "services", "blogPosts"]);

export async function fetchPublishedContent(origin: string): Promise<PublishedContent> {
  const fallbacks = new Map<string, string>();
  const entries = await Promise.all(collections.map(async key => {
    const response = await fetch(new URL("/api/content/" + key, origin), {
      headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    }).catch(() => { throw new Error("Published SEO content unavailable: " + key); });
    if (!response.ok)
      throw new Error("Published SEO content unavailable: " + key + " (HTTP " + response.status + ")");
    const payload = await response.json().catch(() => undefined);
    const data = payload?.data;
    // The current public API caps responses at 500 and has no pagination.
    if (!Array.isArray(data) || data.length >= 500 || (!data.length && requiredCollections.has(key)))
      throw new Error("Invalid, empty required, or potentially truncated SEO collection: " + key);
    const definition = contentDefinitions[key];
    const fields = Object.entries(definition.fields);
    const seenIds = new Set<string>();
    const seenSlugs = new Set<string>();
    const projected = data.map(record => {
      const badContent = () => new Error("Invalid published record in SEO collection: " + key);
      if (!record || typeof record.id !== "string" || !record.id || seenIds.has(record.id))
        throw badContent();
      seenIds.add(record.id);
      if (dynamicCollections.has(key)) {
        const slug = record.slug;
        if (typeof slug !== "string" || slug.length > 200 ||
            !/^[a-z\d]+(?:-[a-z\d]+)*$/.test(slug) || seenSlugs.has(slug))
          throw badContent();
        seenSlugs.add(slug);
      }
      const result: Record<string, unknown> = { id: record.id };
      for (const [field, rule] of fields) {
        const value = record[field];
        const required = definition.required.includes(field);
        if (value === undefined && !required) continue;
        if (!matchesField(value, rule)) throw badContent();
        result[field] = value;
      }
      if (["doctors", "services", "blogPosts"].includes(key)) {
        const textFields = key === "doctors" ? ["name", "specialty"]
          : key === "services" ? ["title", "description"] : ["title", "excerpt", "content", "author"];
        if (textFields.some(field => !(record[field] as string).trim())) throw badContent();
      }
      return result;
    });
    if (payload.mediaFallbacks && typeof payload.mediaFallbacks === "object") {
      for (const [url, fallback] of Object.entries(payload.mediaFallbacks)) {
        if (typeof fallback === "string") fallbacks.set(url, fallback);
      }
    }
    return [key, projected];
  }));
  return {
    collections: Object.fromEntries(entries) as Partial<PublicCollections>,
    mediaFallbacks: Object.fromEntries(fallbacks),
  };
}

function matchesField(value: unknown, rule: { bsonType?: unknown; enum?: readonly unknown[] }) {
  if (rule.enum) return rule.enum.includes(value);
  if (rule.bsonType === "string") return typeof value === "string";
  if (rule.bsonType === "array")
    return Array.isArray(value) && value.every(item => typeof item === "string");
  return typeof value === "number" && Number.isFinite(value);
}

export function contentForPage(published: PublishedContent, route: string): PublishedContent {
  const collections = Object.fromEntries(collectionsForPage(route).map(key => [key, published.collections[key]]));
  if (route === "/") {
    collections.doctors = published.collections.doctors?.filter(doctor => doctor.image).slice(0, 3);
  } else if (route.startsWith("/doctors/")) {
    collections.doctors = published.collections.doctors?.filter(doctor => doctor.slug === route.split("/")[2]);
  } else if (route.startsWith("/blog/")) {
    collections.blogPosts = published.collections.blogPosts?.filter(post => post.slug === route.split("/")[2]);
  }
  const sources = new Set<string>();
  function visit(value: unknown) {
    if (typeof value === "string") sources.add(value);
    else if (value && typeof value === "object") Object.values(value).forEach(visit);
  }
  visit(collections);
  const mediaFallbacks = Object.fromEntries(
    Object.entries(published.mediaFallbacks).filter(([url]) => sources.has(url)),
  );
  return { collections, mediaFallbacks };
}
