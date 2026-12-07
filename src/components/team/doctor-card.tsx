import { Link } from "react-router-dom";
import { MediaImage } from "../shared/media";
import { Heading, Reveal, Text } from "@/ui-kit";
import { ArrowUpRight, Award } from "lucide-react";
import type { Doctor } from "@familydent/contracts/content-types";

interface DoctorCardProps {
  doctor: Doctor;
  onOpen: (doctor: Doctor) => void;
  headingLevel?: 2 | 3;
  id?: string;
}

function DoctorPortrait({ doctor }: { doctor: Doctor }) {
  if (doctor.image) {
    return (
      <MediaImage
        src={doctor.image}
        alt={`Врач ${doctor.name}`}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-[var(--dur-long)] ease-out group-hover:scale-[1.035]"
        style={{ objectPosition: doctor.imagePosition ?? "center top" }}
      />
    );
  }

  const initials = doctor.name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("");

  return (
    <div
      className="flex h-full w-full items-center justify-center bg-ink-2"
      aria-hidden="true"
    >
      <span className="type-display text-paper/35">{initials}</span>
    </div>
  );
}

export function DoctorCard({
  doctor,
  onOpen,
  headingLevel = 2,
  id,
}: DoctorCardProps) {
  const fact =
    doctor.experienceYears ?? doctor.qualification ?? doctor.highlights?.[0];

  return (
    <Reveal
      as="article"
      id={id}
      className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-paper/15 bg-paper/[0.06] transition duration-[var(--dur-long)] hover:-translate-y-1 hover:border-accent/60 focus-within:border-accent"
    >
      <div className="aspect-[4/3] w-full sm:aspect-[4/5] shrink-0 overflow-hidden bg-ink-2">
        <DoctorPortrait doctor={doctor} />
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-col gap-2">
          <Text variant="overline" className="text-accent-2">
            {doctor.specialty}
          </Text>
          <Heading
            level={headingLevel}
            variant="heading-4"
            className="text-pretty text-paper"
          >
            <Link
              to={`/doctors/${encodeURIComponent(doctor.slug)}`}
              className="relative z-10 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
            >
              {doctor.name}
            </Link>
          </Heading>
        </div>
        {doctor.branches?.length ? (
          <Text variant="overline" className="uppercase text-paper/50">
            Филиал: {doctor.branches.join(" · ")}
          </Text>
        ) : null}
        {fact && (
          <Text
            variant="body-sm"
            className="flex items-start gap-2 text-paper/65"
          >
            <Award
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-text"
              aria-hidden="true"
            />
            <span>{fact}</span>
          </Text>
        )}
        <span className="type-body-sm mt-auto inline-flex items-center justify-between border-t border-paper/10 pt-4 text-paper">
          Подробнее
          <ArrowUpRight
            className="h-4 w-4 transition-transform duration-[var(--dur-short)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
      <button
        type="button"
        onClick={() => onOpen(doctor)}
        className="absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-focus"
        aria-label={`Подробнее о враче ${doctor.name}`}
      />
    </Reveal>
  );
}
