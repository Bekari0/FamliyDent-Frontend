import type { ContentType } from "./content-fields.ts";

export type TeamCategory =
  | "doctors"
  | "nurses"
  | "administrators"
  | "management"
  | "technical";

export interface TeamMember {
  id: string;
  slug: string;
  name: string;
  category: TeamCategory;
  position: string;
  shortBio: string;
  image: string;
  experienceYears?: number | string;
  specialties?: string[];
  education?: string[];
}

export interface ClinicSpace {
  id: string;
  slug: string;
  title: string;
  description: string;
  image: string;
  order: number;
  panoramaUrl?: string;
}

export interface TreatmentCase {
  id: string;
  slug: string;
  title: string;
  category:
    | "veneers"
    | "braces"
    | "implantation"
    | "restoration"
    | "orthodontics";
  shortDescription: string;
  beforeImage: string;
  afterImage: string;
  disclaimer: string;
}

export interface EquipmentItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  patientBenefit: string;
  image: string;
}

export interface PatientReview {
  id: string;
  authorName: string;
  source: "google" | "yandex" | "2gis" | "instagram" | "whatsapp" | "video";
  rating?: number;
  text?: string;
  videoUrl?: string;
  videoPoster?: string;
  publishedAt?: string;
  branch?: string;
  sourceUrl?: string;
}

export interface ConcernItem {
  id: string;
  title: string;
  serviceHref: string;
  shortDescription?: string;
}

export interface TourismFeature {
  id: string;
  title: string;
  description: string;
}

export interface AcademyProgram {
  id: string;
  title: string;
  description: string;
}

export interface Doctor {
  id: string;
  slug: string;
  name: string;
  specialty: string;
  qualification?: string;
  experienceYears?: string;
  bio: string[];
  image?: string;
  imagePosition?: string;
  education: string[];
  specialties: string[];
  training?: string[];
  highlights?: string[];
  commonQuestions?: string[];
  branches?: ("Айни" | "Молодёжный")[];
}

export interface Service {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  category: string;
  description: string;
  priceFrom: string;
  duration?: string;
  details?: string[];
  image: string;
  imagePosition?: string;
  mobileImagePosition?: string;
}

export interface PricingItem {
  id: string;
  category: string;
  name: string;
  price: string;
  description?: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  date: string;
  author: string;
  category: string;
  image: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category?: string;
}

export interface ClinicMetric {
  id: string;
  value: number;
  prefix?: string;
  suffix?: string;
  label: string;
  description?: string;
}

export interface TourismStep {
  id: string;
  number: string;
  title: string;
  description: string;
}
export interface TourismComparison {
  id: string;
  service: string;
  tajikistan: string;
  russia: string;
  kazakhstan: string;
  europe: string;
  usa: string;
}
export interface TourismPackage {
  id: string;
  number: string;
  name: string;
  duration: string;
  audience: string;
  description: string;
  image: string;
  imageAlt: string;
}
export interface TourismPlace {
  id: string;
  name: string;
  meta: string;
  image: string;
  className: string;
}

export interface PublicContentByType {
  doctors: Doctor;
  services: Service;
  reviews: PatientReview;
  blogPosts: BlogPost;
  clinicSpaces: ClinicSpace;
  concerns: ConcernItem;
  equipment: EquipmentItem;
  faq: FaqItem;
  metrics: ClinicMetric;
  pricing: PricingItem;
  team: TeamMember;
  treatmentCases: TreatmentCase;
  academyPrograms: AcademyProgram;
  tourismFeatures: TourismFeature;
  tourismRoadmap: TourismStep;
  tourismComparison: TourismComparison;
  tourismPackages: TourismPackage;
  tourismPlaces: TourismPlace;
}

export type PublicCollections = {
  [K in ContentType]: PublicContentByType[K][];
};

export interface PublicContentResponse<K extends ContentType> {
  data: PublicCollections[K];
  mediaFallbacks?: Record<string, string>;
}
