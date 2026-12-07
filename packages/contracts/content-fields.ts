export type PublicField =
  | { type: "string" | "string-array" | "string-or-number" }
  | { type: "number"; minimum?: number; maximum?: number }
  | { enum: readonly string[] };

interface ContentDefinition {
  required: readonly string[];
  fields: Record<string, PublicField>;
}

const string = { type: "string" } as const;
const strings = { type: "string-array" } as const;
const number = { type: "number" } as const;

export const publicContentDefinitions = {
  doctors: {
    required: ["slug", "name", "specialty", "bio", "education", "specialties"],
    fields: {
      slug: string,
      name: string,
      specialty: string,
      qualification: string,
      experienceYears: string,
      bio: strings,
      image: string,
      imagePosition: string,
      education: strings,
      specialties: strings,
      training: strings,
      highlights: strings,
      commonQuestions: strings,
      branches: strings,
    },
  },
  services: {
    required: [
      "slug",
      "title",
      "shortTitle",
      "category",
      "description",
      "priceFrom",
      "image",
    ],
    fields: {
      slug: string,
      title: string,
      shortTitle: string,
      category: string,
      description: string,
      priceFrom: string,
      duration: string,
      details: strings,
      image: string,
      imagePosition: string,
      mobileImagePosition: string,
    },
  },
  reviews: {
    required: ["authorName", "source"],
    fields: {
      authorName: string,
      source: {
        enum: ["google", "yandex", "2gis", "instagram", "whatsapp", "video"],
      },
      rating: { type: "number", minimum: 1, maximum: 5 },
      text: string,
      videoUrl: string,
      videoPoster: string,
      publishedAt: string,
      branch: string,
      sourceUrl: string,
    },
  },
  blogPosts: {
    required: [
      "slug",
      "title",
      "excerpt",
      "content",
      "date",
      "author",
      "category",
      "image",
    ],
    fields: {
      slug: string,
      title: string,
      excerpt: string,
      content: string,
      date: string,
      author: string,
      category: string,
      image: string,
    },
  },
  clinicSpaces: {
    required: ["slug", "title", "description", "image", "order"],
    fields: {
      slug: string,
      title: string,
      description: string,
      image: string,
      order: number,
      panoramaUrl: string,
    },
  },
  concerns: {
    required: ["title", "serviceHref"],
    fields: {
      title: string,
      serviceHref: string,
      shortDescription: string,
    },
  },
  equipment: {
    required: ["slug", "name", "description", "patientBenefit", "image"],
    fields: {
      slug: string,
      name: string,
      description: string,
      patientBenefit: string,
      image: string,
    },
  },
  faq: {
    required: ["question", "answer"],
    fields: {
      question: string,
      answer: string,
      category: string,
    },
  },
  metrics: {
    required: ["label", "value"],
    fields: {
      label: string,
      value: number,
      prefix: string,
      suffix: string,
      description: string,
    },
  },
  pricing: {
    required: ["category", "name", "price"],
    fields: {
      category: string,
      name: string,
      price: string,
      description: string,
    },
  },
  team: {
    required: ["slug", "name", "category", "position", "shortBio", "image"],
    fields: {
      slug: string,
      name: string,
      category: {
        enum: [
          "doctors",
          "nurses",
          "administrators",
          "management",
          "technical",
        ],
      },
      position: string,
      shortBio: string,
      image: string,
      experienceYears: { type: "string-or-number" },
      specialties: strings,
      education: strings,
    },
  },
  treatmentCases: {
    required: [
      "slug",
      "title",
      "category",
      "shortDescription",
      "beforeImage",
      "afterImage",
      "disclaimer",
    ],
    fields: {
      slug: string,
      title: string,
      category: string,
      shortDescription: string,
      beforeImage: string,
      afterImage: string,
      disclaimer: string,
    },
  },
  academyPrograms: {
    required: ["title", "description"],
    fields: {
      title: string,
      description: string,
    },
  },
  tourismFeatures: {
    required: ["title", "description"],
    fields: {
      title: string,
      description: string,
    },
  },
  tourismRoadmap: {
    required: ["number", "title", "description"],
    fields: {
      number: string,
      title: string,
      description: string,
    },
  },
  tourismComparison: {
    required: [
      "service",
      "tajikistan",
      "russia",
      "kazakhstan",
      "europe",
      "usa",
    ],
    fields: {
      service: string,
      tajikistan: string,
      russia: string,
      kazakhstan: string,
      europe: string,
      usa: string,
    },
  },
  tourismPackages: {
    required: [
      "number",
      "name",
      "duration",
      "audience",
      "description",
      "image",
      "imageAlt",
    ],
    fields: {
      number: string,
      name: string,
      duration: string,
      audience: string,
      description: string,
      image: string,
      imageAlt: string,
    },
  },
  tourismPlaces: {
    required: ["name", "meta", "image", "className"],
    fields: {
      name: string,
      meta: string,
      image: string,
      className: string,
    },
  },
} satisfies Record<string, ContentDefinition>;

export type ContentType = keyof typeof publicContentDefinitions;

export function isContentType(value: string): value is ContentType {
  return Object.hasOwn(publicContentDefinitions, value);
}
