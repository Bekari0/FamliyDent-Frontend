import { usePublicContent } from "../../lib/published-content";
import { buttonClass, Container, RevealGroup, SectionHeader } from "@/ui-kit";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { Doctor } from "@familydent/contracts/content-types";
import { DoctorCard } from "../team/doctor-card";
import { DoctorProfileDialog } from "../team/doctor-profile-dialog";

interface FeaturedDoctorsSectionProps {
  onOpenBooking?: (doctorName?: string) => void;
}

export function FeaturedDoctorsSection({
  onOpenBooking,
}: FeaturedDoctorsSectionProps) {
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const { data: doctors = [] } = usePublicContent("doctors");
  const featuredDoctors = doctors.filter(doctor => doctor.image).slice(0, 3);

  return (
    <section
      className="w-full border-b border-on-dark/10 bg-ink section-space text-paper"
      data-ui-scheme="inverse"
      aria-labelledby="featured-doctors-title"
    >
      <Container>
        <SectionHeader
          id="featured-doctors-title"
          eyebrow="Врачи клиники"
          title="Врачи Family Dent"
          description="Познакомьтесь с образованием, опытом и направлениями работы наших специалистов."
          action={
            <Link to="/doctors" className={buttonClass({ variant: "outline", size: "sm", className: "self-start border-on-dark/20 bg-surface/10 text-on-dark shadow-whisper hover:bg-surface/20 tablet:self-auto" })}>
              Все врачи <ArrowRight aria-hidden="true" />
            </Link>
          }
        />

        <RevealGroup className="grid grid-cols-1 gap-6 tablet:grid-cols-2 desktop:grid-cols-3">
          {featuredDoctors.map((doctor) => (
            <DoctorCard
              key={doctor.id}
              doctor={doctor}
              headingLevel={3}
              onOpen={setSelectedDoctor}
            />
          ))}
        </RevealGroup>
      </Container>
      <DoctorProfileDialog
        doctor={selectedDoctor}
        onClose={() => setSelectedDoctor(null)}
        onBook={(doctorName) => {
          setSelectedDoctor(null);
          onOpenBooking?.(doctorName);
        }}
      />
    </section>
  );
}
