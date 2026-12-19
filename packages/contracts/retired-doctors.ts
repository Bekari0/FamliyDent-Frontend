import type { ContentType } from "./content-fields.ts";

// Keep stable identifiers so old content snapshots cannot republish these profiles.
export const retiredDoctorIds = ["doc-ismoilov","doc-nazarov","doc-kosimi"] as const;
export const retiredDoctorSlugs = ["ismoilov-muhammad","nazarov-somon","kosimi-husrav"] as const;
const ids: ReadonlySet<unknown> = new Set(retiredDoctorIds);
const slugs: ReadonlySet<unknown> = new Set(retiredDoctorSlugs);

export function isRetiredDoctorRecord(type: ContentType, value: unknown): boolean {
  if ((type !== "doctors" && type !== "team") || !value || typeof value !== "object")
    return false;
  const { id, slug } = value as { id?: unknown; slug?: unknown };
  return ids.has(id) || slugs.has(slug);
}
