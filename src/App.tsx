import type { Service } from "@familydent/contracts/content-types";
import { Suspense, lazy, useEffect, useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { SiteFooter } from "./components/navigation/site-footer";
import { SiteHeader } from "./components/navigation/site-header";
import { ContentStatusNotice } from "./components/shared/content-status-notice";
import { CookieConsentProvider } from "./components/shared/cookie-consent";
import { SocialContactLauncher } from "./components/shared/social-contact-launcher";
import { RouteHead } from "./components/shared/page-head";

const BookingModal = lazy(() => import("./components/booking/booking-modal").then(m => ({ default: m.BookingModal })));

export const publicPageModules = {
  HomePage: () => import("./pages/HomePage").then(m => ({ default: m.HomePage })),
  DoctorsPage: () => import("./pages/DoctorsPage").then(m => ({ default: m.DoctorsPage })),
  DoctorDetailPage: () => import("./pages/DoctorDetailPage").then(m => ({ default: m.DoctorDetailPage })),
  AboutPage: () => import("./pages/AboutPage").then(m => ({ default: m.AboutPage })),
  ResultsPage: () => import("./pages/ResultsPage").then(m => ({ default: m.ResultsPage })),
  TourismPage: () => import("./pages/TourismPage").then(m => ({ default: m.TourismPage })),
  ServicesPage: () => import("./pages/ServicesPage").then(m => ({ default: m.ServicesPage })),
  ServiceDetailPage: () => import("./pages/ServiceDetailPage").then(m => ({ default: m.ServiceDetailPage })),
  ReviewsPage: () => import("./pages/ReviewsPage").then(m => ({ default: m.ReviewsPage })),
  BlogPage: () => import("./pages/BlogPage").then(m => ({ default: m.BlogPage })),
  BlogPostPage: () => import("./pages/BlogPostPage").then(m => ({ default: m.BlogPostPage })),
  ContactsPage: () => import("./pages/ContactsPage").then(m => ({ default: m.ContactsPage })),
  PrivacyPage: () => import("./pages/PrivacyPage").then(m => ({ default: m.PrivacyPage })),
  NotFoundPage: () => import("./pages/NotFoundPage"),
};

export type PublicPageName = keyof typeof publicPageModules;
type PublicPages = {
  [Name in PublicPageName]: Awaited<ReturnType<(typeof publicPageModules)[Name]>>["default"];
};
const lazyPages = {
  HomePage: lazy(publicPageModules.HomePage),
  DoctorsPage: lazy(publicPageModules.DoctorsPage),
  DoctorDetailPage: lazy(publicPageModules.DoctorDetailPage),
  AboutPage: lazy(publicPageModules.AboutPage),
  ResultsPage: lazy(publicPageModules.ResultsPage),
  TourismPage: lazy(publicPageModules.TourismPage),
  ServicesPage: lazy(publicPageModules.ServicesPage),
  ServiceDetailPage: lazy(publicPageModules.ServiceDetailPage),
  ReviewsPage: lazy(publicPageModules.ReviewsPage),
  BlogPage: lazy(publicPageModules.BlogPage),
  BlogPostPage: lazy(publicPageModules.BlogPostPage),
  ContactsPage: lazy(publicPageModules.ContactsPage),
  PrivacyPage: lazy(publicPageModules.PrivacyPage),
  NotFoundPage: lazy(publicPageModules.NotFoundPage),
};
const UiKitPreview = import.meta.env.DEV
  ? lazy(() => import("./ui-kit/showcase"))
  : null;

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const scrollToHash = () =>
        document
          .getElementById(hash.slice(1))
          ?.scrollIntoView({ block: "start" });
      const frame = requestAnimationFrame(() =>
        requestAnimationFrame(scrollToHash),
      );
      const timeout = window.setTimeout(scrollToHash, 350);
      return () => {
        cancelAnimationFrame(frame);
        window.clearTimeout(timeout);
      };
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash]);

  return null;
}

export default function App({ initialPage }: { initialPage?: Partial<PublicPages> }) {
  const {
    HomePage, DoctorsPage, DoctorDetailPage, AboutPage, ResultsPage, TourismPage,
    ServicesPage, ServiceDetailPage, ReviewsPage, BlogPage, BlogPostPage,
    ContactsPage, PrivacyPage, NotFoundPage,
  } = { ...lazyPages, ...initialPage };
  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<string | undefined>(
    undefined,
  );
  const [selectedService, setSelectedService] = useState<Service>();
  const [bookingRequested, setBookingRequested] = useState(false);

  const handleOpenBooking = (doctorName?: string, service?: Service) => {
    setSelectedDoctor(doctorName);
    setSelectedService(service);
    setBookingRequested(true);
    setBookingOpen(true);
  };

  return (
    <CookieConsentProvider>
      <ScrollToTop />
      <RouteHead />
      <div
        className="flex flex-col min-h-screen bg-paper text-ink font-body selection:bg-accent selection:text-accent-ink"
        data-ui-scheme="default"
      >
        <a href="#main-content" className="skip-link">
          Перейти к содержимому
        </a>
        <SiteHeader
          onOpenBooking={() => handleOpenBooking()}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full pt-[var(--header-height)]"
        >
          <ContentStatusNotice />
          <Suspense
            fallback={
              <div
                className="min-h-screen bg-paper"
                data-ui-scheme="default"
              />
            }
          >
            <Routes>
              {UiKitPreview && (
                <Route path="/ui-kit" element={<UiKitPreview />} />
              )}
              <Route
                path="/"
                element={<HomePage onOpenBooking={handleOpenBooking} />}
              />
              <Route
                path="/people"
                element={<Navigate to="/doctors" replace />}
              />
              <Route
                path="/doctors"
                element={<DoctorsPage onOpenBooking={handleOpenBooking} />}
              />
              <Route path="/doctors/:slug" element={<DoctorDetailPage onOpenBooking={handleOpenBooking} />} />
              <Route path="/about" element={<AboutPage />} />
              <Route
                path="/about/clinic-tour"
                element={<Navigate to="/about" replace />}
              />
              <Route
                path="/about/equipment"
                element={<Navigate to="/about" replace />}
              />
              <Route path="/results" element={<ResultsPage />} />
              <Route path="/tourism" element={<TourismPage />} />
              <Route path="/academy" element={<Navigate to="/" replace />} />
              <Route
                path="/services"
                element={
                  <ServicesPage onOpenBooking={() => handleOpenBooking()} />
                }
              />
              <Route
                path="/services/:slug"
                element={
                  <ServiceDetailPage
                    onOpenBooking={service => handleOpenBooking(undefined, service)}
                  />
                }
              />
              <Route
                path="/pricing"
                element={
                  <ServicesPage onOpenBooking={() => handleOpenBooking()} />
                }
              />
              <Route path="/reviews" element={<ReviewsPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:slug" element={<BlogPostPage />} />
              <Route path="/contacts" element={<ContactsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/faq" element={<Navigate to="/#faq" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>

        <SiteFooter />

        <SocialContactLauncher />

        <Suspense fallback={null}>
          {bookingRequested && <BookingModal
            isOpen={bookingOpen}
            onClose={() => setBookingOpen(false)}
            preselectedDoctor={selectedDoctor}
            preselectedService={selectedService}
          />}
        </Suspense>
      </div>
    </CookieConsentProvider>
  );
}
