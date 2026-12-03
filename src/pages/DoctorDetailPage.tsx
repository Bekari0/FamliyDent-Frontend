import { Container, Heading, buttonClass } from "@/ui-kit";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PageHead } from "../components/shared/page-head";
import { DoctorProfile } from "../components/team/doctor-profile-dialog";
import { getContent } from "../lib/api";
import type { Doctor } from "../lib/data/types";
import { usePublishedContent } from "../lib/published-content";
import { doctorMetadata, missingPage } from "../lib/seo";

export function DoctorDetailPage({ onOpenBooking }: { onOpenBooking: (name: string) => void }) {
  const { slug } = useParams();
  const published = usePublishedContent("doctors");
  const [result, setResult] = useState<{ doctors?: Doctor[]; offline?: boolean }>();

  useEffect(() => {
    let active = true;
    void getContent<Doctor>("doctors").then(doctors => {
      if (active) setResult({ doctors });
    }, () => {
      if (active) setResult({ offline: true });
    });
    return () => { active = false; };
  }, []);

  const doctors = result?.doctors ?? published;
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
      ) : doctors || result?.offline ? (
        <>
          <PageHead page={missingPage} />
          <Heading level={1}>{result?.offline ? "Не удалось загрузить профиль" : "Врач не найден"}</Heading>
        </>
      ) : (
        <p role="status">Загрузка профиля…</p>
      )}
    </Container>
  );
}
