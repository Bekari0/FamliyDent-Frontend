import { Link } from "react-router-dom";
import { MediaImage } from "../shared/media";
import { Button, Heading, Reveal, Text } from "@/ui-kit";
import { ArrowUpRight, Award } from "lucide-react";
import type { Doctor } from "../../lib/data/types";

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
        className="size-full object-cover motion-safe:transition-transform motion-safe:duration-(--dur-long) motion-safe:group-hover:scale-[1.035]"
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
      className="group flex min-w-0 flex-col rounded-xl border border-paper/15 bg-paper/6 transition-colors focus-within:border-accent hover:border-accent/60"
    >
      <div className="aspect-4/3 overflow-hidden rounded-t-xl bg-ink-2">
        <DoctorPortrait doctor={doctor} />
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5 desktop:p-6">
        <div className="flex flex-col gap-2">
          <Text variant="overline" className="text-accent-2">
            {doctor.specialty}
          </Text>
          <Heading
            level={headingLevel}
            variant="heading-4"
            className="text-pretty wrap-anywhere text-paper"
          >
            <Link
              to={`/doctors/${encodeURIComponent(doctor.slug)}`}
              className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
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
            className="flex items-start gap-2 wrap-anywhere text-paper/75"
          >
            <Award
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-text"
              aria-hidden="true"
            />
            <span>{fact}</span>
          </Text>
        )}
        <Button
          variant="outline"
          size="sm"
          className="mt-auto self-start"
          onClick={() => onOpen(doctor)}
          aria-label={`Подробнее о враче ${doctor.name}`}
        >
          Подробнее <ArrowUpRight aria-hidden="true" />
        </Button>
      </div>
    </Reveal>
  );
}
