import { usePublicContent } from "../lib/published-content";
import { MediaImage } from "../components/shared/media";
import {
  Button,
  Container,
  Heading,
  Reveal,
  RevealGroup,
  RevealHeading,
  Text,
} from "@/ui-kit";
import { ArrowRight, Calendar } from "lucide-react";
import { m as motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import type { Service } from "@familydent/contracts/content-types";
import "./services-page.css";

const MotionMediaImage = motion.create(MediaImage);

interface ServicesPageProps {
  onOpenBooking: () => void;
}

export function ServiceTile({
  service,
  index,
  related = false,
}: {
  service: Service;
  index: number;
  related?: boolean;
}) {
  const number = String(index + 1).padStart(2, "0");
  return (
    <Reveal
      as="li"
      id={related ? undefined : service.slug}
      className={`min-w-0 scroll-mt-24 motion-reduce:[transform:none]! motion-reduce:opacity-100!${!related && (index === 0 || index === 7) ? " desktop:col-span-2" : ""}`}
    >
      <Link
        className="group relative flex size-full min-h-full items-end overflow-hidden rounded-md bg-ink px-4 pb-4 pt-16 text-paper no-underline max-tablet:px-3 max-tablet:pb-3 max-tablet:pt-14"
        to={`/services/${service.slug}`}
        aria-label={`${number} ${service.shortTitle}`}
      >
        <MediaImage
          className="absolute inset-0 size-full object-cover transition-transform duration-(--dur-long) ease-(--ease-out) group-hover:scale-103 motion-reduce:group-hover:scale-100"
          src={service.image}
          alt={`${service.title} в клинике Family Dent`}
          loading="lazy"
          decoding="async"
          width="640"
          height="480"
          style={{
            objectPosition:
              service.mobileImagePosition || service.imagePosition,
          }}
        />
        <span className="service-tile__shade pointer-events-none absolute inset-0" aria-hidden="true" />
        <span aria-hidden="true" className="type-overline absolute left-4 top-4 max-tablet:left-3 max-tablet:top-3">{number}</span>
        <Heading level={3} variant="heading-4" className="relative min-w-0 hyphens-auto text-balance wrap-anywhere max-tablet:type-heading-5">
          {service.shortTitle}
        </Heading>
        <ArrowRight className="absolute top-4 right-4 size-5 transition-transform duration-(--dur-short) ease-(--ease-out) group-hover:translate-x-[0.3rem] max-tablet:top-3 max-tablet:right-3 max-tablet:w-4" aria-hidden="true" />
      </Link>
    </Reveal>
  );
}

const treatmentSteps = [
  "Диагностика",
  "Индивидуальный план",
  "Качественные материалы",
  "Профессиональное лечение",
  "Контроль результата",
];

export function ServicesPage({ onOpenBooking }: ServicesPageProps) {
  const reduceMotion = useReducedMotion();
  const { data: services = [] } = usePublicContent("services");
  return (
    <div className="services-page min-h-screen overflow-clip bg-paper text-ink">
      <section
        className="relative flex min-h-[min(28rem,calc(100svh-var(--header-height)))] items-end overflow-hidden bg-ink text-paper tablet:min-h-[min(30rem,calc(100svh-var(--header-height)))]"
        data-ui-scheme="inverse"
        aria-labelledby="services-hero-title"
      >
        <MotionMediaImage
          className="absolute inset-0 size-full object-cover contrast-103 object-[50%_48%] saturate-86 motion-reduce:[transform:none]! motion-reduce:opacity-100!"
          src="/images/services/DSC08274.webp"
          alt="Цифровая диагностика в клинике Family Dent"
          loading="eager"
          fetchPriority="high"
          width="1440"
          height="960"
          initial={reduceMotion ? false : { scale: 1.035 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="services-hero__shade pointer-events-none absolute inset-0" aria-hidden="true" />
        <motion.div
          className="page-container relative z-1 flex flex-col items-start gap-4 py-(--hero-y)"
          initial={reduceMotion ? false : { opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          <Text variant="overline" className="uppercase text-brand-text">
            Услуги Family Dent
          </Text>
          <Heading level={1} id="services-hero-title" className="max-w-[17ch]">
            Все направления стоматологии
            <br className="max-tablet:hidden" />в одной клинике
          </Heading>
          <Text variant="body" className="max-w-160 text-pretty text-paper/84">
            От профилактики и лечения зубов до имплантации, ортодонтии и
            эстетической стоматологии — все основные направления в одной
            клинике.
          </Text>
          <Button size="lg" onClick={onOpenBooking}>
            Записаться на консультацию <ArrowRight aria-hidden="true" />
          </Button>
        </motion.div>
      </section>

      <section
        className="overflow-hidden section-space bg-surface"
        aria-labelledby="services-catalog-title"
      >
        <Container>
          <header className="flex items-start justify-between gap-6 border-b border-rule-2 pb-10 max-tablet:flex-col tablet:items-end tablet:gap-16">
            <div>
              <Text variant="overline" className="uppercase text-brand-text">
                12 направлений
              </Text>
              <RevealHeading level={2} id="services-catalog-title" className="mt-3">
                Выберите направление
              </RevealHeading>
            </div>
            <Text variant="body" className="max-w-136 text-muted">
              Откройте страницу услуги, чтобы узнать подробнее о лечении и
              записаться на консультацию.
            </Text>
          </header>
          <RevealGroup as="ul" role="list" className="grid list-none auto-rows-[minmax(10rem,auto)] grid-cols-2 gap-2 pt-6 tablet:auto-rows-[minmax(clamp(10rem,14vw,12rem),auto)] tablet:grid-cols-[repeat(3,1fr)] tablet:gap-3 desktop:grid-cols-4">
            {services.map((service, index) => (
              <ServiceTile key={service.id} service={service} index={index} />
            ))}
          </RevealGroup>
        </Container>
      </section>

      <section
        className="overflow-hidden section-space bg-ink text-paper"
        data-ui-scheme="inverse"
        aria-labelledby="services-process-title"
      >
        <Container>
          <header className="pb-10">
            <Text variant="overline" className="uppercase text-brand-text">
              Подход к лечению
            </Text>
            <RevealHeading
              level={2}
              id="services-process-title"
              className="mt-3 max-w-[18ch]"
            >
              От диагностики до контроля результата
            </RevealHeading>
          </header>
          <ol role="list" className="grid list-none grid-cols-1 border-y border-paper/24 tablet:grid-cols-[repeat(3,1fr)] desktop:grid-cols-5">
            {treatmentSteps.map((step, index) => (
              <li key={step} className="flex min-h-19 items-center gap-4 border-b border-paper/24 p-4 tablet:min-h-34 tablet:flex-col tablet:items-stretch tablet:justify-between tablet:border-r tablet:border-b-0 tablet:last:border-r-0">
                <span className="type-overline text-brand-text" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <strong className="type-heading-6 min-w-0 wrap-anywhere">{step}</strong>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section
        className="overflow-hidden section-space bg-paper-2"
        aria-labelledby="services-final-title"
      >
        <Container className="flex items-start justify-between gap-6 max-tablet:flex-col tablet:items-end tablet:gap-16">
          <div>
            <Text variant="overline" className="uppercase text-brand-text">
              Первый шаг
            </Text>
            <RevealHeading level={2} id="services-final-title" className="my-4 max-w-[17ch]">
              Не знаете, какое направление вам подходит?
            </RevealHeading>
            <Text variant="body" className="max-w-168 text-muted">
              Начните с консультации и диагностики — врач оценит состояние зубов
              и составит индивидуальный план лечения.
            </Text>
          </div>
          <Button size="lg" onClick={onOpenBooking}>
            <Calendar aria-hidden="true" />
            Записаться на консультацию
          </Button>
        </Container>
      </section>
    </div>
  );
}
