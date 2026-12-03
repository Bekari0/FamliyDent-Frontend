export interface PageMetadata {
  title: string;
  description: string;
  canonicalPath?: string;
  image?: string;
  type?: "website" | "article";
  noindex?: boolean;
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

export const dynamicSections = ["/services", "/blog"] as const;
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
  return section ? pages[section] : missingPage;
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
