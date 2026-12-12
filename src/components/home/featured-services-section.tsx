import {
  Button,
  buttonClass,
  Container,
  Heading,
  readCssToken,
  RevealGroup,
  RevealItem,
  SectionHeader,
  Text,
} from "@/ui-kit";
import { ArrowRight, CheckCircle2, ChevronRight, Clock, Sparkles } from "lucide-react";
import { m as motion, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import type { Service } from "@familydent/contracts/content-types";
import { usePublicContent } from "../../lib/published-content";
import { MediaImage } from "../shared/media";

function ServicePreview({
  service,
  onOpenBooking,
}: {
  service: Service;
  onOpenBooking: (service: Service) => void;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion || typeof document === "undefined" ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: "easeInOut" }}
      className="flex flex-col gap-4 rounded-b-2xl border border-t-0 border-rule bg-surface p-4 desktop:min-h-120 desktop:gap-6 desktop:rounded-3xl desktop:border-t desktop:bg-paper desktop:p-8 desktop:shadow-card"
    >
      <div className="relative aspect-video overflow-hidden rounded-xl bg-paper-2 desktop:rounded-2xl desktop:shadow-md">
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
        <Text as="span" variant="caption" className="absolute top-3 right-3 hidden items-center gap-1.5 rounded-xl border border-on-dark/10 bg-ink/90 px-3 py-1.5 text-accent-2 backdrop-blur-md desktop:inline-flex">
          <Clock className="size-4" aria-hidden="true" />
          {service.duration || "45–60 мин"}
        </Text>
      </div>
      <div>
        <Heading level={3} variant="heading-4" className="hidden wrap-anywhere desktop:mb-3 desktop:block">{service.title}</Heading>
        <Text variant="body-sm" tone="secondary">{service.description}</Text>
      </div>
      {!!service.details?.length && (
        <ul className="grid gap-1.5 desktop:grid-cols-2 desktop:gap-2.5">
          {service.details.map((detail) => (
            <li key={detail} className="type-caption flex items-start gap-2 wrap-anywhere desktop:rounded-xl desktop:border desktop:border-rule desktop:bg-surface desktop:p-2.5 desktop:shadow-2xs">
              <CheckCircle2 className="size-4 shrink-0 text-brand-text" aria-hidden="true" />
              {detail}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3 desktop:mt-auto desktop:border-t desktop:border-rule desktop:pt-4">
        <Button className="w-full rounded-xl desktop:w-auto" onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          onOpenBooking(service);
        }}>
          <Sparkles className="hidden desktop:block" aria-hidden="true" />
          <span className="desktop:hidden">Записаться на консультацию</span>
          <span className="hidden desktop:inline">Записаться на этот приём</span>
        </Button>
        <Link to={`/services/${service.slug}`} className={buttonClass({ variant: "outline", className: "hidden rounded-xl desktop:inline-flex" })}>
          Подробнее <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </motion.div>
  );
}

export function FeaturedServicesSection({ onOpenBooking }: { onOpenBooking: (service: Service) => void }) {
  const { data: services = [] } = usePublicContent("services");
  const [selectedServiceId, setSelectedServiceId] = useState<string>();
  const activeServiceId = selectedServiceId ?? services[0]?.id;
  const lastPointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const desktop = window.matchMedia(`(min-width: ${readCssToken("--breakpoint-desktop")})`);
    const restorePreview = () => {
      if (desktop.matches) {
        setSelectedServiceId((id) => id === "" ? undefined : id);
      }
    };
    desktop.addEventListener("change", restorePreview);
    return () => desktop.removeEventListener("change", restorePreview);
  }, []);

  return (
    <section className="section-space border-b border-rule bg-paper-2 text-ink" aria-labelledby="featured-services-title">
      <Container>
        <SectionHeader
          id="featured-services-title"
          eyebrow="Направления лечения"
          title="Основные услуги клиники"
          description="Персональный подход, цифровая точность и гарантия качества для всей семьи."
          action={
            <Link to="/services" className={buttonClass({ variant: "outline", size: "sm", className: "self-start bg-paper shadow-whisper hover:bg-accent-soft tablet:self-auto" })}>
              Все услуги <ArrowRight aria-hidden="true" />
            </Link>
          }
        />

        {!!services.length && (
          <RevealGroup
            className="flex flex-col desktop:grid desktop:content-start desktop:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] desktop:grid-rows-[repeat(var(--service-count),auto)] desktop:gap-x-8"
            style={{ "--service-count": services.length } as CSSProperties}
          >
            {services.map((service, index) => {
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
                    onPointerMove={(event) => {
                      if (event.pointerType !== "mouse") return;
                      // Scrolling can move a different row underneath a stationary pointer.
                      const { clientX: x, clientY: y } = event;
                      if (lastPointer.current?.x === x && lastPointer.current.y === y) return;
                      lastPointer.current = { x, y };
                      if (
                        !isOpen &&
                        window.matchMedia(`(min-width: ${readCssToken("--breakpoint-desktop")})`).matches &&
                        !document.activeElement?.closest("[data-service-preview]")
                      ) {
                        setSelectedServiceId(service.id);
                      }
                    }}
                    onClick={(event) => {
                      const desktop = window.matchMedia(`(min-width: ${readCssToken("--breakpoint-desktop")})`).matches;
                      if (desktop || !isOpen) setSelectedServiceId(service.id);
                      else setSelectedServiceId("");

                      if (!desktop && !isOpen) {
                        const trigger = event.currentTarget;
                        requestAnimationFrame(() => trigger.scrollIntoView({ block: "start" }));
                      }
                    }}
                    className={`type-body-sm flex min-h-14 min-w-0 scroll-mt-4 cursor-pointer items-center justify-between gap-4 rounded-2xl border border-rule bg-paper px-4 py-3 text-left font-bold text-ink transition-colors hover:bg-paper-3 desktop:type-heading-6 desktop:col-start-1 desktop:p-4.5 desktop:shadow-whisper ${index > 0 ? "mt-3 desktop:mt-2.5" : ""} ${isOpen ? "max-desktop:rounded-b-none desktop:border-ink desktop:bg-ink desktop:text-paper desktop:shadow-lg desktop:hover:bg-ink" : ""}`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={`size-2.5 shrink-0 rounded-full ${isOpen ? "bg-accent" : "bg-rule-2"}`} aria-hidden="true" />
                      <span className="min-w-0 wrap-anywhere">{service.title}</span>
                    </span>
                    <ChevronRight className={`size-4 shrink-0 transition-transform ${isOpen ? "rotate-90 text-brand-text desktop:translate-x-1 desktop:rotate-0 desktop:text-accent-2" : "text-muted"}`} aria-hidden="true" />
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
