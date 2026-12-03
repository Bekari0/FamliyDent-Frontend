import { MediaImage } from "../components/shared/media";
import {
  Button,
  buttonClass,
  Heading,
  RevealGroup,
  RevealHeading,
  RevealItem,
  Text,
} from "@/ui-kit";
import { ArrowLeft, ArrowRight, Calendar, Clock } from "lucide-react";
import { m as motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getContent } from "../lib/api";
import { mediaUrl } from "../lib/media";
import { PageHead } from "../components/shared/page-head";
import { seoOrigin } from "../lib/seo";
import type { Service } from "../lib/data/types";
import { ServiceTile } from "./ServicesPage";
import "./service-detail-page.css";

const MotionMediaImage = motion.create(MediaImage);

interface ServiceDetailPageProps {
  onOpenBooking: (serviceName: string) => void;
}

export function ServiceDetailPage({ onOpenBooking }: ServiceDetailPageProps) {
  const { slug } = useParams();
  const reduceMotion = useReducedMotion();
  const [services, setServices] = useState<Service[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "offline">("loading");
  const index = services.findIndex((item) => item.slug === slug);
  const service = index >= 0 ? services[index] : null;

  useEffect(() => {
    let active = true;
    void getContent<Service>("services").then(data => {
      if (!active) return;
      setServices(data);
      setState("ready");
    }, () => {
      if (active) setState("offline");
    });
    return () => { active = false; };
  }, []);

  if (state === "loading")
    return (
      <div className="service-not-found min-h-screen" role="status">
        <div>
          <Text variant="overline" className="services-page__eyebrow">
            Загрузка…
          </Text>
        </div>
      </div>
    );
  if (!service)
    return (
      <div className="service-not-found">
        {state === "ready" && <PageHead page={{
          title: "Услуга не найдена — Family Dent",
          description: "Вернитесь в каталог услуг Family Dent.",
          noindex: true,
        }} />}
        <div>
          <Text variant="overline" className="services-page__eyebrow">
            {state === "offline" ? "Временно недоступно" : "404 / Услуга не найдена"}
          </Text>
          <RevealHeading level={1}>{state === "offline" ? "Не удалось загрузить услугу" : "Такого направления нет"}</RevealHeading>
          <Text variant="body">
            Вернитесь в каталог и выберите подходящую услугу.
          </Text>
          <Link to="/services" className={buttonClass()}>
            <ArrowLeft aria-hidden="true" />
            Все услуги
          </Link>
        </div>
      </div>
    );

  const canonicalPath = `/services/${encodeURIComponent(service.slug)}`;
  const related = [1, 2, 3].slice(0, services.length - 1).map(
    (offset) => services[(index + offset) % services.length],
  );
  const number = String(index + 1).padStart(2, "0");

  return (
    <div className="service-detail">
      <PageHead section="/services" label={service.title}
        page={{ title: `${service.title} — Family Dent`, description: service.description, canonicalPath, image: mediaUrl(service.image) }}
        schema={[{ "@type": "Service", name: service.title, description: service.description,
          url: `${seoOrigin}${canonicalPath}`, provider: { "@id": `${seoOrigin}/#clinic` } }]}
      />
      <section
        className="service-detail-hero"
        data-ui-scheme="inverse"
        aria-labelledby="service-title"
      >
        <MotionMediaImage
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
        <div className="service-detail-hero__shade" aria-hidden="true" />
        <motion.div
          className="service-detail__container service-detail-hero__content"
          initial={reduceMotion ? false : { opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
        >
          <Link className="service-detail__back" to="/services">
            <ArrowLeft aria-hidden="true" />
            Все услуги
          </Link>
          <Text variant="overline" className="service-detail__eyebrow">
            {number} / {services.length}
          </Text>
          <Heading level={1} id="service-title">
            {service.title}
          </Heading>
          <Text variant="body" className="service-detail-hero__lead">
            {service.description}
          </Text>
          <div className="service-detail-hero__actions">
            <span>
              <Clock aria-hidden="true" />
              Длительность · {service.duration}
            </span>
            <Button size="lg" onClick={() => onOpenBooking(service.title)}>
              Записаться <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </motion.div>
      </section>

      <section
        className="service-benefits"
        aria-labelledby="service-benefits-title"
      >
        <div className="service-detail__container service-benefits__layout">
          <div>
            <Text variant="overline" className="service-detail__eyebrow">
              Что входит
            </Text>
            <RevealHeading level={2} id="service-benefits-title">
              Внимание к каждой детали лечения
            </RevealHeading>
            <Text variant="body">{service.description}</Text>
          </div>
          <RevealGroup as="ol">
            {service.details?.map((detail, detailIndex) => (
              <RevealItem as="li" key={detail}>
                <span>{String(detailIndex + 1).padStart(2, "0")}</span>
                <strong>{detail}</strong>
              </RevealItem>
            ))}
          </RevealGroup>
        </div>
      </section>

      <section className="service-booking" data-ui-scheme="inverse">
        <div className="service-detail__container service-booking__inner">
          <div>
            <Text variant="overline" className="service-detail__eyebrow">
              Консультация
            </Text>
            <RevealHeading level={2}>
              Составим индивидуальный план лечения
            </RevealHeading>
          </div>
          <Button size="lg" onClick={() => onOpenBooking(service.title)}>
            <Calendar aria-hidden="true" />
            Записаться
          </Button>
        </div>
      </section>

      <section
        className="service-related"
        aria-labelledby="service-related-title"
      >
        <div className="service-detail__container">
          <header>
            <Text variant="overline" className="service-detail__eyebrow">
              Продолжить выбор
            </Text>
            <RevealHeading level={2} id="service-related-title">
              Другие направления
            </RevealHeading>
          </header>
          <RevealGroup className="service-related__grid">
            {related.map((item) => (
              <ServiceTile
                key={item.id}
                service={item}
                index={services.indexOf(item)}
                compact
              />
            ))}
          </RevealGroup>
        </div>
      </section>
    </div>
  );
}
