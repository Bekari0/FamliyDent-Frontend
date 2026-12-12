import type { Service } from "@familydent/contracts/content-types";
import { BookingSection } from "../components/home/booking-section";
import { ClinicMetricsSection } from "../components/home/clinic-metrics-section";
import { FeaturedDoctorsSection } from "../components/home/featured-doctors-section";
import { FeaturedServicesSection } from "../components/home/featured-services-section";
import { HomeFaqSection } from "../components/home/home-faq-section";
import { HomeHero } from "../components/home/home-hero";
import { PatientReviewsSection } from "../components/home/patient-reviews-section";
import { TreatmentResultsSection } from "../components/home/treatment-results-section";

interface HomePageProps {
  onOpenBooking: (doctorName?: string, service?: Service) => void;
}

export function HomePage({ onOpenBooking }: HomePageProps) {
  return (
    <div
      className="w-full flex flex-col min-h-screen bg-paper text-ink"
      data-ui-scheme="default"
    >
      <HomeHero onOpenBooking={() => onOpenBooking()} />
      <ClinicMetricsSection />
      <FeaturedServicesSection onOpenBooking={service => onOpenBooking(undefined, service)} />
      <FeaturedDoctorsSection onOpenBooking={onOpenBooking} />
      <TreatmentResultsSection />
      <PatientReviewsSection />
      <HomeFaqSection />
      <BookingSection />
    </div>
  );
}
