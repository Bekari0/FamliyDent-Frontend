import { publicContentDefinitions, type ContentType, type PublicField } from "./content-fields.ts";

const requiredText: Partial<Record<ContentType, readonly string[]>> = {
  doctors: ["name", "specialty"],
  services: ["title", "description"],
  blogPosts: ["title", "excerpt", "content", "author"],
};

function matchesField(value: unknown, rule: PublicField): boolean {
  if ("enum" in rule) return typeof value === "string" && rule.enum.includes(value);
  switch (rule.type) {
    case "string": return typeof value === "string";
    case "string-array": return Array.isArray(value) && value.every(item => typeof item === "string");
    case "string-or-number":
      return typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
    case "number": return typeof value === "number" && Number.isFinite(value);
  }
}

export function projectPublishedRecord(type: ContentType, value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id) return;
  const texts = requiredText[type];
  if (texts) {
    const slug = record.slug;
    if (typeof slug !== "string" || slug.length > 200 || !/^[a-z\d]+(?:-[a-z\d]+)*$/.test(slug))
      return;
    if (texts.some(field => {
      const text = record[field];
      return typeof text !== "string" || !text.trim();
    })) return;
  }
  const definition = publicContentDefinitions[type];
  const result: Record<string, unknown> = { id: record.id };
  for (const [field, rule] of Object.entries(definition.fields)) {
    const value = record[field];
    if (value === undefined && !(definition.required as readonly string[]).includes(field)) continue;
    if (!matchesField(value, rule)) return;
    result[field] = value;
  }
  return result;
}
