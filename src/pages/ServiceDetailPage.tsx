import type { Service } from "@familydent/contracts/content-types";
import { MediaImage } from "../components/shared/media";
import {
  Button,
  Container,
  buttonClass,
  Heading,
  RevealGroup,
  RevealHeading,
  RevealItem,
  Text,
} from "@/ui-kit";
import { ArrowLeft, ArrowRight, Calendar, Clock } from "lucide-react";
import { m as motion, useReducedMotion } from "motion/react";
import { Link, useParams } from "react-router-dom";
import { usePublicContent } from "../lib/published-content";
import { PageHead } from "../components/shared/page-head";
import { serviceMetadata } from "../lib/seo";
import { ServiceTile } from "./ServicesPage";
import "./service-detail-page.css";

const MotionMediaImage = motion.create(MediaImage);

interface ServiceDetailPageProps {
  onOpenBooking: (service: Service) => void;
}

export function ServiceDetailPage({ onOpenBooking }: ServiceDetailPageProps) {
  const { slug } = useParams();
  const reduceMotion = useReducedMotion();
  const { data: services = [], status: state } = usePublicContent("services");
  const index = services.findIndex(item => item.slug === slug);
  const service = services[index];

  if (!service && (state === "loading" || state === "snapshot"))
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-(--page-gutter) text-ink" role="status">
        <div className="max-w-176 text-center">
          <Text variant="overline" className="uppercase text-brand-text">
            Загрузка…
          </Text>
        </div>
      </div>
    );
  if (!service)
    return (
      <div className="grid min-h-[70svh] place-items-center bg-paper p-(--page-gutter) text-ink">
        {state === "ready" && <PageHead page={{
          title: "Услуга не найдена — Family Dent",
          description: "Вернитесь в каталог услуг Family Dent.",
          noindex: true,
        }} />}
        <div className="max-w-176 text-center">
          <Text variant="overline" className="uppercase text-brand-text">
            {state === "offline" ? "Временно недоступно" : "404 / Услуга не найдена"}
          </Text>
          <RevealHeading level={1} className="my-4">{state === "offline" ? "Не удалось загрузить услугу" : "Такого направления нет"}</RevealHeading>
          <Text variant="body" className="text-muted">
            Вернитесь в каталог и выберите подходящую услугу.
          </Text>
          <Link to="/services" className={buttonClass({ className: "mt-6 bg-ink text-paper" })}>
            <ArrowLeft aria-hidden="true" />
            Все услуги
          </Link>
        </div>
      </div>
    );

  const related = [1, 2, 3].slice(0, services.length - 1).map(
    (offset) => services[(index + offset) % services.length],
  );
  const number = String(index + 1).padStart(2, "0");

  return (
    <div className="service-detail bg-paper text-ink">
      <PageHead page={serviceMetadata(service)} />
      <section
        className="relative flex min-h-[min(32rem,calc(100svh-var(--header-height)))] items-end overflow-hidden bg-ink text-paper tablet:min-h-(--hero-min-height)"
        data-ui-scheme="inverse"
        aria-labelledby="service-title"
      >
        <MotionMediaImage
          className="absolute inset-0 size-full object-cover contrast-103 saturate-88 motion-reduce:[transform:none]! motion-reduce:opacity-100!"
          src={service.image}
          alt={`${service.title} в клинике Family Dent`}
          loading="eager"
          fetchPriority="high"
          width="1440"
          height="960"
          style={{
            objectPosition:
              service.mobileImagePosition || service.imagePosition,
          }}
          initial={reduceMotion ? false : { scale: 1.04 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="service-detail-hero__shade pointer-events-none absolute inset-0" aria-hidden="true" />
        <motion.div
          className="page-container relative z-1 flex flex-col items-start gap-6 py-(--hero-y)"
          initial={reduceMotion ? false : { opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
        >
          <Link className="type-body-sm inline-flex items-center gap-2 text-paper no-underline" to="/services">
            <ArrowLeft className="w-4" aria-hidden="true" />
            Все услуги
          </Link>
          <Text variant="overline" className="uppercase text-brand-text">
            {number} / {services.length}
          </Text>
          <Heading level={1} id="service-title" className="max-w-[18ch]">
            {service.title}
          </Heading>
          <Text variant="body" className="max-w-172 text-pretty text-paper/84">
            {service.description}
          </Text>
          <div className="flex items-center gap-10 max-tablet:w-full max-tablet:flex-col max-tablet:items-start max-tablet:gap-4">
            <span className="type-body-sm flex items-center gap-2">
              <Clock className="w-4" aria-hidden="true" />
              Длительность · {service.duration}
            </span>
            <Button size="lg" onClick={() => onOpenBooking(service)}>
              Записаться <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </motion.div>
      </section>

      <section
        className="overflow-hidden section-space bg-surface"
        aria-labelledby="service-benefits-title"
      >
        <Container className="grid grid-cols-1 gap-[clamp(var(--space-xl),6vw,var(--space-3xl))] tablet:grid-cols-[5fr_7fr]">
          <div>
            <Text variant="overline" className="uppercase text-brand-text">
              Что входит
            </Text>
            <RevealHeading level={2} id="service-benefits-title" className="my-4 max-w-[14ch]">
              Внимание к каждой детали лечения
            </RevealHeading>
            <Text variant="body" className="max-w-148 text-muted">{service.description}</Text>
          </div>
          <RevealGroup as="ol" role="list" className="list-none border-t border-rule-2">
            {service.details?.map((detail, detailIndex) => (
              <RevealItem as="li" key={detail} className="grid min-h-26 grid-cols-[2.5rem_1fr] items-center gap-4 border-b border-rule-2 tablet:grid-cols-[4rem_1fr] motion-reduce:[transform:none]! motion-reduce:opacity-100!">
                <span className="type-overline text-brand-text" aria-hidden="true">{String(detailIndex + 1).padStart(2, "0")}</span>
                <strong className="type-heading-4">{detail}</strong>
              </RevealItem>
            ))}
          </RevealGroup>
        </Container>
      </section>

      <section className="overflow-hidden section-space bg-ink text-paper" data-ui-scheme="inverse" aria-labelledby="service-booking-title">
        <Container className="flex items-end justify-between gap-10 max-tablet:flex-col max-tablet:items-start">
          <div>
            <Text variant="overline" className="uppercase text-brand-text">
              Консультация
            </Text>
            <RevealHeading level={2} id="service-booking-title" className="mt-4 max-w-[15ch]">
              Составим индивидуальный план лечения
            </RevealHeading>
          </div>
          <Button size="lg" onClick={() => onOpenBooking(service)}>
            <Calendar aria-hidden="true" />
            Записаться
          </Button>
        </Container>
      </section>

      <section
        className="overflow-hidden section-space bg-paper-2"
        aria-labelledby="service-related-title"
      >
        <Container>
          <header className="pb-10">
            <Text variant="overline" className="uppercase text-brand-text">
              Продолжить выбор
            </Text>
            <RevealHeading level={2} id="service-related-title" className="mt-4">
              Другие направления
            </RevealHeading>
          </header>
          <RevealGroup as="ul" role="list" className="grid list-none auto-rows-[minmax(12rem,auto)] grid-cols-1 gap-3 tablet:auto-rows-[minmax(14rem,auto)] tablet:grid-cols-[repeat(3,1fr)]">
            {related.map((item) => (
              <ServiceTile
                key={item.id}
                service={item}
                index={services.indexOf(item)}
                related
              />
            ))}
          </RevealGroup>
        </Container>
      </section>
    </div>
  );
}
