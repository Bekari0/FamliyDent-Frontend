import { isRetiredDoctorRecord } from "@familydent/contracts/retired-doctors";
import { projectPublishedRecord } from "@familydent/contracts/published-record";
import type { PublicCollections } from "@familydent/contracts/content-types";
import type { PublishedContent } from "../src/lib/published-content";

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
    const seenIds = new Set<unknown>();
    const seenSlugs = new Set<unknown>();
    const projected = data.filter(record => !isRetiredDoctorRecord(key, record)).map(record => {
      const row = projectPublishedRecord(key, record);
      if (!row || seenIds.has(row.id) || (row.slug !== undefined && seenSlugs.has(row.slug)))
        throw new Error("Invalid published record in SEO collection: " + key);
      seenIds.add(row.id);
      if (row.slug !== undefined) seenSlugs.add(row.slug);
      return row;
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
