import { contentDefinitions, type ContentType } from "../database/schema.js";

const requiredText: Partial<Record<ContentType, readonly string[]>> = {
  doctors: ["name", "specialty"],
  services: ["title", "description"],
  blogPosts: ["title", "excerpt", "content", "author"],
};

function matchesField(value: unknown, rule: { bsonType?: unknown; enum?: readonly unknown[] }) {
  if (rule.enum) return rule.enum.includes(value);
  const types = Array.isArray(rule.bsonType) ? rule.bsonType : [rule.bsonType];
  if (typeof value === "string") return types.includes("string");
  if (types.includes("array"))
    return Array.isArray(value) && value.every(item => typeof item === "string");
  return types.some(type => ["int", "long", "double", "decimal"].includes(String(type)))
    && typeof value === "number" && Number.isFinite(value);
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
  const definition = contentDefinitions[type];
  const result: Record<string, unknown> = { id: record.id };
  for (const [field, rule] of Object.entries(definition.fields)) {
    const value = record[field];
    if (value === undefined && !definition.required.includes(field)) continue;
    if (!matchesField(value, rule)) return;
    result[field] = value;
  }
  return result;
}
