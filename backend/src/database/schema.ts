import { publicContentDefinitions, isContentType, type ContentType, type PublicField } from "@familydent/contracts/content-fields";
import { extendPlatformCollections } from "./platform-schema.js";
import type { Db, Document, IndexDescription } from "mongodb";

export const SCHEMA_VERSION = "001_domain_collections";
export const PLATFORM_VERSION = "004_backend_platform";
export const DEFAULT_DATABASE = "familydent_web";

const string = { bsonType: "string" };
const number = { bsonType: ["int", "long", "double", "decimal"] };
const date = { bsonType: "date" };
const objectId = { bsonType: "objectId" };
const nullableString = { bsonType: ["string", "null"] };

const contentCollections = {
  doctors: "doctors",
  services: "services",
  reviews: "reviews",
  blogPosts: "articles",
  clinicSpaces: "clinic_spaces",
  concerns: "patient_concerns",
  equipment: "equipment",
  faq: "faqs",
  metrics: "clinic_metrics",
  pricing: "prices",
  team: "team_members",
  treatmentCases: "treatment_cases",
  academyPrograms: "academy_programs",
  tourismFeatures: "tourism_features",
  tourismRoadmap: "tourism_steps",
  tourismComparison: "tourism_comparisons",
  tourismPackages: "tourism_packages",
  tourismPlaces: "tourism_places",
} as const satisfies Record<ContentType, string>;

function databaseField(field: PublicField): Document {
  if ("enum" in field) return { enum: field.enum };
  switch (field.type) {
    case "string": return string;
    case "string-array": return { bsonType: "array", items: string };
    case "string-or-number": return { bsonType: ["string", "int", "long", "double"] };
    case "number": {
      const { type, ...bounds } = field;
      return { ...number, ...bounds };
    }
  }
}

function databaseContentDefinition(type: ContentType) {
  const { required, fields } = publicContentDefinitions[type];
  return {
    collection: contentCollections[type],
    required,
    fields: Object.fromEntries(Object.entries(fields).map(([name, rule]) => [name, databaseField(rule)])),
  };
}

export const contentDefinitions = Object.fromEntries(
  Object.keys(contentCollections).filter(isContentType).map(type => [type, databaseContentDefinition(type)]),
) as Record<ContentType, ReturnType<typeof databaseContentDefinition>>;

export { isContentType, type ContentType };

export function assertWebsiteDatabase(name: string): string {
  if (!/^familydent_web(?:_[a-z0-9_]+)?$/.test(name)) {
    throw new Error(
      "MONGODB_DATABASE must be familydent_web or a familydent_web_* environment database; legacy databases are not valid targets",
    );
  }
  return name;
}

interface CollectionDefinition {
  name: string;
  validator: Document;
  indexes: IndexDescription[];
}

function schema(
  required: string[],
  fields: Record<string, Document>,
): Document {
  return {
    $jsonSchema: {
      bsonType: "object",
      additionalProperties: false,
      required: [...new Set(["_id", ...required])],
      properties: { _id: objectId, ...fields },
    },
  };
}

export function collectionDefinitions(): CollectionDefinition[] {
  const timestamps = { createdAt: date, updatedAt: date };
  const content = Object.values(contentDefinitions).map<CollectionDefinition>(
    (definition) => ({
      name: definition.collection,
      validator: schema(
        [
          "id",
          "sortOrder",
          "publicationStatus",
          "createdAt",
          "updatedAt",
          ...definition.required,
        ],
        {
          id: { ...string, minLength: 1 },
          sortOrder: { ...number, minimum: 0 },
          publicationStatus: { enum: ["draft", "published", "archived"] },
          ...timestamps,
          ...definition.fields,
        },
      ),
      indexes: [
        { key: { id: 1 }, name: "id_unique", unique: true },
        {
          key: { publicationStatus: 1, sortOrder: 1, _id: 1 },
          name: "published_order",
        },
        ...("slug" in definition.fields
          ? [{ key: { slug: 1 }, name: "slug_unique", unique: true }]
          : []),
      ] as IndexDescription[],
    }),
  );
  const definitions: CollectionDefinition[] = [
    ...content,
    {
      name: "media_assets",
      validator: schema(["localPath", "status", "createdAt", "updatedAt"], {
        localPath: { ...string, pattern: "^/(images|videos|icons)/" },
        cloudUrl: nullableString,
        status: { enum: ["pending_upload", "ready", "orphaned"] },
        ...timestamps,
        references: {
          bsonType: "array",
          items: {
            bsonType: "object",
            required: ["collection", "documentId", "field"],
            additionalProperties: false,
            properties: {
              collection: string,
              documentId: string,
              field: string,
            },
          },
        },
      }),
      indexes: [
        { key: { localPath: 1 }, name: "local_path_unique", unique: true },
        { key: { status: 1 }, name: "media_status" },
      ],
    },
    {
      name: "users",
      validator: schema(
        [
          "name",
          "email",
          "passwordHash",
          "passwordSalt",
          "createdAt",
          "updatedAt",
        ],
        {
          name: { ...string, minLength: 1, maxLength: 120 },
          email: {
            ...string,
            pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
            maxLength: 200,
          },
          passwordHash: { ...string, pattern: "^[a-f0-9]{128}$" },
          passwordSalt: { ...string, pattern: "^[a-f0-9]{32}$" },
          ...timestamps,
        },
      ),
      indexes: [{ key: { email: 1 }, name: "email_unique", unique: true }],
    },
    {
      name: "sessions",
      validator: schema(["tokenHash", "userId", "createdAt", "expiresAt"], {
        tokenHash: { ...string, pattern: "^[a-f0-9]{64}$" },
        userId: objectId,
        createdAt: date,
        expiresAt: date,
      }),
      indexes: [
        { key: { tokenHash: 1 }, name: "token_unique", unique: true },
        { key: { userId: 1 }, name: "session_user" },
        {
          key: { expiresAt: 1 },
          name: "session_expiry",
          expireAfterSeconds: 0,
        },
      ],
    },
    ...["bookings", "tourism_consultations"].map<CollectionDefinition>(
      (name) => ({
        name,
        validator: schema(
          [
            "name",
            "phone",
            "status",
            "source",
            "createdAt",
            "updatedAt",
            ...(name === "tourism_consultations"
              ? ["email", "country", "service"]
              : []),
          ],
          {
            name: { ...string, minLength: 1, maxLength: 120 },
            phone: { ...string, minLength: 1, maxLength: 40 },
            email: string,
            doctor: string,
            doctorId: string,
            service: string,
            serviceId: string,
            preferredDate: date,
            telegram: string,
            country: string,
            message: string,
            status: { enum: ["new", "confirmed", "completed", "cancelled"] },
            source: string,
            requestIp: string,
            ...timestamps,
          },
        ),
        indexes: [
          { key: { status: 1, createdAt: -1 }, name: "status_created" },
          { key: { phone: 1, createdAt: -1 }, name: "phone_created" },
        ] as IndexDescription[],
      }),
    ),
    {
      name: "schema_migrations",
      validator: {
        $jsonSchema: {
          bsonType: "object",
          required: ["_id", "completedAt"],
          properties: {
            _id: string,
            completedAt: date,
            sourceDatabase: string,
            counts: { bsonType: "object" },
          },
        },
      },
      indexes: [],
    },
  ];
  return extendPlatformCollections(definitions);
}

export async function setupDatabase(database: Db): Promise<void> {
  assertWebsiteDatabase(database.databaseName);
  const existing = new Set(
    (await database.listCollections({}, { nameOnly: true }).toArray()).map(
      (c) => c.name,
    ),
  );
  for (const definition of collectionDefinitions()) {
    const validation = {
      validator: definition.validator,
      validationLevel: "strict" as const,
      validationAction: "error" as const,
    };
    if (existing.has(definition.name)) {
      await database.command({ collMod: definition.name, ...validation });
    } else {
      await database.createCollection(definition.name, validation);
    }
    if (definition.indexes.length)
      await database
        .collection(definition.name)
        .createIndexes(definition.indexes);
  }
  for (const version of [SCHEMA_VERSION, PLATFORM_VERSION]) {
    await database
      .collection<{ _id: string; completedAt: Date }>("schema_migrations")
      .updateOne(
        { _id: version },
        { $set: { completedAt: new Date() } },
        { upsert: true },
      );
  }
}
