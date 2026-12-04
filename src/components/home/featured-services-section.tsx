import {
  Button,
  buttonClass,
  Container,
  Heading,
  RevealGroup,
  RevealItem,
  SectionHeader,
  Text,
} from "@/ui-kit";
import { ArrowRight, CheckCircle2, ChevronRight, Clock, Sparkles } from "lucide-react";
import { m as motion, useReducedMotion } from "motion/react";
import { Fragment, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import type { Service } from "../../lib/data/types";
import { usePublicContent } from "../../lib/published-content";
import { MediaImage } from "../shared/media";

function ServicePreview({
  service,
  onOpenBooking,
}: {
  service: Service;
  onOpenBooking: () => void;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion || typeof document === "undefined" ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: "easeInOut" }}
      className="flex flex-col gap-4 rounded-xl border border-rule bg-surface p-5 shadow-whisper desktop:gap-6 desktop:p-6"
    >
      <div className="relative aspect-video overflow-hidden rounded-lg bg-paper-2">
        <MediaImage
          src={service.image}
          alt={`${service.title} в клинике Family Dent`}
          loading="lazy"
          decoding="async"
          width="900"
          height="506"
          style={{
            "--service-image-position": service.imagePosition || "center",
            "--service-mobile-image-position": service.mobileImagePosition || "var(--service-image-position)",
          } as CSSProperties}
          className="size-full object-cover [object-position:var(--service-mobile-image-position)] desktop:[object-position:var(--service-image-position)]"
        />
        <Text as="span" variant="caption" className="absolute top-3 right-3 inline-flex items-center gap-2 rounded-md bg-ink/90 px-3 py-1 text-paper">
          <Clock className="size-4" aria-hidden="true" />
          {service.duration || "45–60 мин"}
        </Text>
      </div>
      <div>
        <Heading level={3} variant="heading-4" className="mb-2 wrap-anywhere">{service.title}</Heading>
        <Text variant="body-sm" tone="secondary">{service.description}</Text>
      </div>
      {!!service.details?.length && (
        <ul className="grid gap-3 tablet:grid-cols-2">
          {service.details.map((detail) => (
            <li key={detail} className="type-caption flex items-start gap-2 rounded-lg border border-rule p-3 wrap-anywhere">
              <CheckCircle2 className="size-4 shrink-0 text-brand-text" aria-hidden="true" />
              {detail}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3 border-t border-rule pt-4">
        <Button onClick={onOpenBooking}>
          <Sparkles aria-hidden="true" />
          <span className="desktop:hidden">Записаться на консультацию</span>
          <span className="hidden desktop:inline">Записаться на этот приём</span>
        </Button>
        <Link to="/services" className={buttonClass({ variant: "outline" })}>
          Подробнее <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </motion.div>
  );
}

export function FeaturedServicesSection({ onOpenBooking }: { onOpenBooking: () => void }) {
  const { data: services = [] } = usePublicContent("services");
  const [selection, setSelection] = useState<{ id: string; hovering?: boolean }>();
  const activeServiceId = selection?.id ?? services[0]?.id;

  return (
    <section className="section-space border-b border-rule bg-paper-2 text-ink" aria-labelledby="featured-services-title">
      <Container>
        <SectionHeader
          id="featured-services-title"
          eyebrow="Направления лечения"
          title="Основные услуги клиники"
          description="Персональный подход, цифровая точность и гарантия качества для всей семьи."
          action={
            <Link to="/services" className={buttonClass({ variant: "outline", size: "sm", className: "self-start" })}>
              Все услуги <ArrowRight aria-hidden="true" />
            </Link>
          }
        />

        {!!services.length && (
          <RevealGroup
            className="grid content-start gap-4 desktop:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] desktop:grid-rows-[repeat(var(--service-count),auto)] desktop:gap-x-6 desktop:gap-y-3"
            style={{ "--service-count": services.length } as CSSProperties}
          >
            {services.map((service) => {
              const isOpen = service.id === activeServiceId;
              const buttonId = `service-trigger-${service.id}`;
              const panelId = `service-panel-${service.id}`;

              return (
                <Fragment key={service.id}>
                  <RevealItem
                    as="button"
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onPointerEnter={(event) => {
                      if (event.pointerType === "mouse" && !document.activeElement?.closest("[data-service-preview]")) {
                        setSelection({ id: service.id, hovering: true });
                      }
                    }}
                    onClick={() => setSelection({ id: isOpen && !selection?.hovering ? "" : service.id })}
                    className={`type-heading-6 flex min-h-14 min-w-0 cursor-pointer items-center justify-between gap-4 rounded-lg border px-4 py-3 text-left transition-colors desktop:col-start-1 ${isOpen ? "border-ink bg-ink text-paper" : "border-rule bg-paper text-ink hover:bg-paper-3"}`}
                    data-ui-scheme={isOpen ? "inverse" : "default"}
                  >
                    <span className="min-w-0 wrap-anywhere">{service.title}</span>
                    <ChevronRight className={`size-4 shrink-0 text-brand-text transition-transform ${isOpen ? "rotate-90 desktop:rotate-0" : ""}`} aria-hidden="true" />
                  </RevealItem>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    hidden={!isOpen}
                    data-service-preview=""
                    className="min-w-0 desktop:col-start-2 desktop:row-span-full desktop:self-start"
                  >
                    {isOpen && <ServicePreview service={service} onOpenBooking={onOpenBooking} />}
                  </div>
                </Fragment>
              );
            })}
          </RevealGroup>
        )}
      </Container>
    </section>
  );
}
