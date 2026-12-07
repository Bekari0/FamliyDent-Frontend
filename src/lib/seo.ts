import type { BlogPost, Doctor, Service } from "@familydent/contracts/content-types";
import { mediaUrl } from "./media";

export interface PageMetadata {
  title: string;
  description: string;
  canonicalPath?: string;
  image?: string;
  type?: "website" | "article";
  noindex?: boolean;
  detail?: {
    section: (typeof dynamicSections)[number];
    name: string;
    entity: Record<string, unknown>;
    clinicRelation: "worksFor" | "provider" | "publisher";
  };
}

export const SITE_NAME = "Family Dent";
export const pages: Record<string, PageMetadata> = {
  "/": {
    title: "Family Dent — семейная стоматология в Душанбе",
    description: "Семейная стоматология Family Dent в Душанбе. Услуги для взрослых и детей, специалисты клиники, контакты филиалов и заявка на консультацию.",
  },
  "/doctors": {
    title: "Врачи Family Dent — стоматологи в Душанбе",
    description: "Профили стоматологов Family Dent: специализация, образование, опыт и филиалы. Выберите врача по направлению и оставьте заявку на консультацию.",
  },
  "/about": {
    title: "О клинике — Family Dent Душанбе",
    description: "О стоматологии Family Dent в Душанбе. Филиалы, оборудование, фотографии помещений и видеоэкскурсия по клинике.",
  },
  "/results": {
    title: "Результаты лечения — Family Dent Душанбе",
    description: "Примеры работ стоматологов Family Dent с фотографиями до и после лечения и описанием каждого случая.",
  },
  "/tourism": {
    title: "Стоматологический туризм в Душанбе — Family Dent",
    description: "Консультация для пациентов из других стран и городов. Как спланировать лечение в Family Dent и поездку в Таджикистан.",
  },
  "/services": {
    title: "Стоматологические услуги — Family Dent Душанбе",
    description: "Направления стоматологии Family Dent в Душанбе: терапия, имплантация, ортодонтия, детская стоматология и другие услуги.",
  },
  "/pricing": {
    title: "Услуги и цены — Family Dent Душанбе",
    description: "Каталог стоматологических услуг Family Dent с указанием стоимости там, где она опубликована.",
    canonicalPath: "/services",
  },
  "/reviews": {
    title: "Отзывы пациентов — Family Dent Душанбе",
    description: "Отзывы пациентов о посещении стоматологии Family Dent. Текстовые отзывы, видео и ссылки на площадки, где они опубликованы.",
  },
  "/blog": {
    title: "Блог о стоматологии — Family Dent Душанбе",
    description: "Статьи Family Dent о стоматологическом лечении и подготовке к приёму. Советы по уходу за зубами и полостью рта.",
  },
  "/privacy": {
    title: "Политика конфиденциальности — Family Dent",
    description: "Какие сведения передают формы записи и консультации Family Dent. Редакция на согласовании.",
    noindex: true,
  },
  "/contacts": {
    title: "Контакты и адреса филиалов — Family Dent Душанбе",
    description: "Контакты стоматологии Family Dent в Душанбе. Как добраться до филиалов на улице Айни и улице Немат Карабаева и связаться с клиникой.",
  },
};

export const aliases: Record<string, string> = {
  "/people": "/doctors",
  "/about/clinic-tour": "/about",
  "/about/equipment": "/about",
  "/academy": "/",
  "/faq": "/#faq",
};

export const dynamicSections = ["/services", "/blog", "/doctors"] as const;
export const missingPage: PageMetadata = {
  title: "Страница не найдена — Family Dent",
  description: "Вернитесь на главную страницу или выберите раздел сайта Family Dent.",
  noindex: true,
};

export function metadataForPath(path: string): PageMetadata {
  const cleanPath = path.replace(/\/+$/, "") || "/";
  const canonical = Object.hasOwn(aliases, cleanPath) ? aliases[cleanPath].split("#")[0] : cleanPath;
  if (Object.hasOwn(pages, canonical)) {
    const page = pages[canonical];
    return { ...page, canonicalPath: page.canonicalPath ?? canonical };
  }
  const section = dynamicSections.find(value => new RegExp(`^${value}/[^/]+$`).test(cleanPath));
  // The API owns existence and metadata of views that depend on published content.
  return section ? { ...pages[section], noindex: true } : missingPage;
}

const publicEnv = (import.meta as ImportMeta & { env?: Record<string, string> }).env;
export const seoOrigin = publicEnv?.VITE_SITE_URL || "";
export const indexingEnabled = publicEnv?.VITE_SEO_INDEX === "true";
export const defaultSocialImage = publicEnv?.VITE_SEO_IMAGE || "";

export function breadcrumbs(origin: string, trail: readonly [name: string, path: string][]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], index) => ({
      "@type": "ListItem", position: index + 1, name, item: new URL(path, origin).href,
    })),
  };
}

export function clinicSchema(origin: string) {
  const clinic = { "@id": `${origin}/#clinic`, "@type": "Organization", name: SITE_NAME, url: `${origin}/` };
  return [clinic, ...["Улица Айни, 45", "Улица Немат Карабаева, 29"].map((streetAddress, index) => ({
    "@id": `${origin}/contacts#${index === 0 ? "ayni" : "molodezhny"}`,
    "@type": "Dentist",
    name: SITE_NAME,
    telephone: "+992446606600",
    url: `${origin}/contacts`,
    parentOrganization: { "@id": clinic["@id"] },
    address: { "@type": "PostalAddress", streetAddress, addressLocality: "Душанбе", addressCountry: "TJ" },
  }))];
}

const labels: Record<string, string> = {
  "/": "Главная", "/doctors": "Врачи", "/about": "О клинике", "/results": "Результаты",
  "/tourism": "Стоматологический туризм", "/services": "Услуги", "/reviews": "Отзывы",
  "/blog": "Блог", "/contacts": "Контакты",
};

function absoluteImage(source?: string) {
  if (!source) return undefined;
  const image = mediaUrl(source);
  return image.startsWith("https://") ? image : undefined;
}

export function doctorMetadata(doctor: Doctor): PageMetadata {
  const name = doctor.name;
  return {
    title: `${name} — ${doctor.specialty} | Family Dent`,
    description: `${name} — ${doctor.specialty} в Family Dent. Образование, направления работы и запись на приём.`,
    canonicalPath: `/doctors/${encodeURIComponent(doctor.slug)}`,
    image: absoluteImage(doctor.image),
    detail: {
      section: "/doctors", name, clinicRelation: "worksFor",
      entity: { "@type": "Person", name, jobTitle: doctor.specialty },
    },
  };
}

export function serviceMetadata(service: Service): PageMetadata {
  return {
    title: `${service.title} — Family Dent`,
    description: service.description,
    canonicalPath: `/services/${encodeURIComponent(service.slug)}`,
    image: absoluteImage(service.image),
    detail: {
      section: "/services", name: service.title, clinicRelation: "provider",
      entity: { "@type": "Service", name: service.title, description: service.description },
    },
  };
}

function articleDate(date: string): string | undefined {
  const months = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ];
  const local = /^(\d{1,2})\s+([а-я]+)\s+(\d{4})$/iu.exec(date.trim());
  const month = local && months.indexOf(local[2].toLowerCase()) + 1;
  const iso = local && month
    ? `${local[3]}-${String(month).padStart(2, "0")}-${local[1].padStart(2, "0")}`
    : date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === iso) return iso;
}

export function articleMetadata(post: BlogPost): PageMetadata {
  const datePublished = articleDate(post.date);
  return {
    title: `${post.title} — Блог Family Dent`,
    description: post.excerpt,
    canonicalPath: `/blog/${encodeURIComponent(post.slug)}`,
    image: absoluteImage(post.image),
    type: "article",
    detail: {
      section: "/blog", name: post.title, clinicRelation: "publisher",
      entity: {
        "@type": "BlogPosting", headline: post.title, description: post.excerpt, inLanguage: "ru",
        author: { "@type": post.author === SITE_NAME ? "Organization" : "Person", name: post.author },
        ...(datePublished ? { datePublished } : {}),
      },
    },
  };
}

export function pageSchema(page: PageMetadata, origin: string, doctors?: readonly Doctor[]) {
  const path = page.canonicalPath;
  if (!origin || !path) return [];
  const trail: [string, string][] = [["Главная", "/"]];
  const graph: Record<string, unknown>[] = [];
  if (["/", "/about", "/contacts"].includes(path) || page.detail || doctors?.length)
    graph.push(...clinicSchema(origin));
  if (page.detail) {
    const { section, name, entity, clinicRelation } = page.detail;
    const url = new URL(path, origin).href;
    trail.push([labels[section], section], [name, path]);
    graph.push({
      ...entity, "@id": `${url}#main`, url,
      ...(page.image ? { image: page.image } : {}),
      [clinicRelation]: { "@id": `${origin}/#clinic` },
    });
  } else if (path !== "/" && labels[path]) {
    trail.push([labels[path], path]);
  }
  if (path === "/doctors" && doctors?.length) {
    graph.push({
      "@type": "ItemList",
      itemListElement: doctors.map((doctor, index) => {
        const url = `${origin}/doctors/${encodeURIComponent(doctor.slug)}`;
        return { "@type": "ListItem", position: index + 1, item: { "@id": `${url}#main`, url } };
      }),
    });
  }
  if (trail.length > 1) graph.push(breadcrumbs(origin, trail));
  return graph;
}
