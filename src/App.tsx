import { Suspense, lazy, useEffect, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { SiteFooter } from "./components/navigation/site-footer";
import { SiteHeader } from "./components/navigation/site-header";
import { OrbitalRings } from "./components/OrbitalRings";
import { ContentStatusNotice } from "./components/shared/content-status-notice";
import { CookieConsentProvider } from "./components/shared/cookie-consent";
import { SocialContactLauncher } from "./components/shared/social-contact-launcher";
import { RouteHead } from "./components/shared/page-head";

const AuthDialog = lazy(() => import("./components/auth/auth-dialog").then(m => ({ default: m.AuthDialog })));
const BookingModal = lazy(() => import("./components/booking/booking-modal").then(m => ({ default: m.BookingModal })));

const HomePage = lazy(() =>
  import("./pages/HomePage").then((m) => ({ default: m.HomePage })),
);
const DoctorsPage = lazy(() =>
  import("./pages/DoctorsPage").then((m) => ({ default: m.DoctorsPage })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })),
);
const ResultsPage = lazy(() =>
  import("./pages/ResultsPage").then((m) => ({ default: m.ResultsPage })),
);
const TourismPage = lazy(() =>
  import("./pages/TourismPage").then((m) => ({ default: m.TourismPage })),
);
const ServicesPage = lazy(() =>
  import("./pages/ServicesPage").then((m) => ({ default: m.ServicesPage })),
);
const ServiceDetailPage = lazy(() =>
  import("./pages/ServiceDetailPage").then((m) => ({
    default: m.ServiceDetailPage,
  })),
);
const ReviewsPage = lazy(() =>
  import("./pages/ReviewsPage").then((m) => ({ default: m.ReviewsPage })),
);
const BlogPage = lazy(() =>
  import("./pages/BlogPage").then((m) => ({ default: m.BlogPage })),
);
const BlogPostPage = lazy(() =>
  import("./pages/BlogPostPage").then((m) => ({ default: m.BlogPostPage })),
);
const ContactsPage = lazy(() =>
  import("./pages/ContactsPage").then((m) => ({ default: m.ContactsPage })),
);
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const UiKitPreview = import.meta.env.DEV
  ? lazy(() => import("./ui-kit/showcase"))
  : null;

export { OrbitalRings };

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

export default function App() {
  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<string | undefined>(
    undefined,
  );
  const [authOpen, setAuthOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<string>();
  const [bookingRequested, setBookingRequested] = useState(false);
  const [authRequested, setAuthRequested] = useState(false);

  const handleOpenBooking = (doctorName?: string, serviceName?: string) => {
    setSelectedDoctor(doctorName);
    setSelectedService(serviceName);
    setBookingRequested(true);
    setBookingOpen(true);
  };

  return (
    <BrowserRouter>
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
            onOpenAuth={() => {
              setAuthRequested(true);
              setAuthOpen(true);
            }}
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
                      onOpenBooking={serviceName => handleOpenBooking(undefined, serviceName)}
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
            {authRequested && <AuthDialog isOpen={authOpen} onClose={() => setAuthOpen(false)} />}
          </Suspense>
        </div>
      </CookieConsentProvider>
    </BrowserRouter>
  );
}
