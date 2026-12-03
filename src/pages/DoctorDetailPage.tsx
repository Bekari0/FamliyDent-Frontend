import { Container, Heading, buttonClass } from "@/ui-kit";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { PageHead } from "../components/shared/page-head";
import { DoctorProfile } from "../components/team/doctor-profile-dialog";
import { usePublicContent } from "../lib/published-content";
import { doctorMetadata, missingPage } from "../lib/seo";

export function DoctorDetailPage({ onOpenBooking }: { onOpenBooking: (name: string) => void }) {
  const { slug } = useParams();
  const { data: doctors, status } = usePublicContent("doctors");
  const doctor = doctors?.find(item => item.slug === slug);

  return (
    <Container className="section-space flex flex-col gap-6">
      <Link to="/doctors" className={buttonClass({ className: "self-start" })}>
        <ArrowLeft aria-hidden="true" />
        Все врачи
      </Link>
      {doctor ? (
        <>
          <PageHead page={doctorMetadata(doctor)} />
          <DoctorProfile doctor={doctor} onBook={onOpenBooking} standalone />
        </>
      ) : (status === "ready" || status === "offline") ? (
        <>
          <PageHead page={missingPage} />
          <Heading level={1}>{status === "offline" ? "Не удалось загрузить профиль" : "Врач не найден"}</Heading>
        </>
      ) : (
        <p role="status">Загрузка профиля…</p>
      )}
    </Container>
  );
}
