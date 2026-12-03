import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { getContent, reportContentUnavailable } from "./api";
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

const PublishedContentContext = createContext<Partial<PublicCollections>>({});

export function PublishedContentProvider({ collections, children }: {
  collections?: Partial<PublicCollections>;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const [entry, setEntry] = useState(() => collections ? { pathname, collections } : undefined);
  // The HTML may contain only a subset of a collection for its entry route.
  const snapshot = entry?.pathname === pathname ? entry.collections : undefined;
  useEffect(() => {
    if (entry && !snapshot) setEntry(undefined);
  }, [entry, snapshot]);

  return <PublishedContentContext.Provider value={snapshot ?? {}}>{children}</PublishedContentContext.Provider>;
}

export function usePublicContent<K extends keyof PublicCollections>(key: K) {
  const { pathname } = useLocation();
  const snapshot = useContext(PublishedContentContext)[key];
  const [result, setResult] = useState<{ key: K; pathname: string; data?: PublicCollections[K] }>();
  const current = result?.key === key && result.pathname === pathname ? result : undefined;

  useEffect(() => {
    let active = true;
    setResult(undefined);
    void getContent<PublicCollections[K][number]>(key).then(data => {
      if (active) setResult({ key, pathname, data: data as PublicCollections[K] });
    }, () => {
      if (!active) return;
      reportContentUnavailable();
      setResult({ key, pathname });
    });
    return () => { active = false; };
  }, [key, pathname]);

  const status = current?.data !== undefined ? "ready"
    : current ? "offline"
    : snapshot ? "snapshot" : "loading";
  return { data: current?.data ?? snapshot, status };
}
