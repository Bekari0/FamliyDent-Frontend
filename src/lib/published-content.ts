import { createContext, useContext } from "react";
import type * as Content from "./data/types";

export interface PublicCollections {
  doctors: Content.Doctor[];
  services: Content.Service[];
  blogPosts: Content.BlogPost[];
  reviews: Content.PatientReview[];
  clinicSpaces: Content.ClinicSpace[];
  faq: Content.FaqItem[];
  metrics: Content.ClinicMetric[];
  treatmentCases: Content.TreatmentCase[];
  tourismRoadmap: Content.TourismStep[];
  tourismComparison: Content.TourismComparison[];
  tourismPackages: Content.TourismPackage[];
  tourismPlaces: Content.TourismPlace[];
}

export interface PublishedContent {
  collections: Partial<PublicCollections>;
  mediaFallbacks: Record<string, string>;
}

export const PublishedContentContext = createContext<Partial<PublicCollections>>({});

export function usePublishedContent<K extends keyof PublicCollections>(key: K) {
  return useContext(PublishedContentContext)[key];
}
