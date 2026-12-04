import { usePublicContent } from "../../lib/published-content";
import { MediaImage } from "../shared/media";
import { buttonClass, Container, Heading, Text } from "@/ui-kit";
import { ArrowRight, Star } from "lucide-react";
import { Link } from "react-router-dom";
import type { PatientReview } from "../../lib/data/types";

const platformLinks = [
  {
    name: "Google Maps",
    shortName: "Google",
    href: "https://www.google.com/maps/place/Family+Dent/@38.563438,68.8018967,17z/data=!4m8!3m7!1s0x38b5d1aba35cafc3:0xd10cb723db2752e2!8m2!3d38.563438!4d68.8044716!9m1!1b1!16s%2Fg%2F11jv8kdh_9",
    icon: "https://cdn.jsdelivr.net/gh/glincker/thesvg@main/public/icons/google-maps/default.svg",
  },
  {
    name: "Яндекс Карты",
    shortName: "Яндекс",
    href: "https://yandex.ru/maps/org/femili_dent/16415187433/reviews/",
    icon: "https://cdn.jsdelivr.net/gh/glincker/thesvg@main/public/icons/yandex/default.svg",
  },
  {
    name: "2ГИС",
    shortName: "2ГИС",
    href: "https://2gis.tj/dushanbe/search/Family%20Dent",
    icon: "https://static.2gis.com/favicon.ico",
  },
] as const;

const sourceLabels: Partial<Record<PatientReview["source"], string>> = {
  google: "Google",
  yandex: "Яндекс",
  "2gis": "2ГИС",
  video: "Видео",
};

function ReviewCard({ review }: { review: PatientReview }) {
  const content = (
    <article
      className="flex flex-col justify-between gap-4 rounded-lg bg-surface p-5 text-ink motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-translate-y-1 desktop:p-6"
      data-ui-scheme="default"
    >
      <div className="flex flex-col gap-4">
        {review.rating !== undefined && <div
          className="flex items-center gap-1"
          role="img"
          aria-label={`${review.rating} из 5`}
        >
          {Array.from({ length: review.rating }).map((_, index) => (
            <Star
              key={index}
              aria-hidden="true"
              className="size-4 fill-warn text-warn"
            />
          ))}
        </div>}
        <Text variant="body-sm" className="text-pretty text-ink-2">
          {review.text}
        </Text>
      </div>
      <footer className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Heading level={3} variant="heading-6">
            {review.authorName}
          </Heading>
          <Text variant="body-sm" className="text-muted">
            {review.publishedAt}
          </Text>
        </div>
        <span className="type-overline uppercase text-brand-text">
          {sourceLabels[review.source] ?? review.source}
        </span>
      </footer>
    </article>
  );

  return review.sourceUrl ? (
    <a
      href={review.sourceUrl}
      target="_blank"
      rel="noreferrer"
    >
      {content}
    </a>
  ) : (
    content
  );
}

export function PatientReviewsSection() {
  const { data: reviews = [] } = usePublicContent("reviews");

  return (
    <section
      aria-labelledby="patient-reviews-title"
      className="section-space bg-paper"
      data-ui-scheme="default"
    >
      <Container className="rounded-xl bg-paper-2 desktop:grid desktop:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div className="flex min-w-0 flex-col items-start gap-6 p-5 desktop:p-8">
          <Heading
            level={2}
            variant="heading-6"
            id="patient-reviews-title"
            className="uppercase text-brand-text"
          >
            Что говорят наши пациенты?
          </Heading>

          <div className="flex flex-wrap items-center gap-4">
            {platformLinks.map((platform) => (
              <a
                key={platform.name}
                href={platform.href}
                target="_blank"
                rel="noreferrer"
                className="type-caption flex min-h-11 items-center gap-2 rounded-sm px-1 text-ink transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label={`Отзывы Family Dent на ${platform.name}`}
              >
                <MediaImage
                  src={platform.icon}
                  alt=""
                  width="24"
                  height="24"
                  className="size-6 object-contain"
                />
                <span>{platform.shortName}</span>
              </a>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <strong className="type-stat text-brand-text">4,8 / 5</strong>
            <Text variant="body" className="text-brand-text">
              Отзывы на картах
            </Text>
            <Text variant="overline" className="text-muted">
              Яндекс: 12 оценок · 6 отзывов
            </Text>
          </div>

          <Text
            variant="body-sm"
            className="max-w-sm text-pretty text-muted"
          >
            Реальные истории пациентов о лечении, внимании врачей и атмосфере
            Family Dent. Выберите площадку, чтобы посмотреть оригиналы отзывов.
          </Text>

          <Link
            to="/reviews"
            className={buttonClass({ variant: "outline", size: "sm" })}
          >
            <span>Изучить все отзывы</span>
            <ArrowRight
              aria-hidden="true"
              className="size-5 transition-transform duration-300 group-hover:translate-x-1"
            />
          </Link>
        </div>

        {reviews.length > 0 && (
          <div
            role="region"
            aria-label="Отзывы пациентов на картах"
            tabIndex={0}
            className="min-w-0 snap-x snap-mandatory overflow-x-auto rounded-b-xl border-t border-rule p-4 focus-visible:-outline-offset-2 desktop:max-h-144 desktop:snap-none desktop:overflow-y-auto desktop:overscroll-contain desktop:rounded-l-none desktop:rounded-r-xl desktop:border-t-0 desktop:border-l"
          >
            <ul role="list" className="grid auto-cols-[min(100%,var(--container-sm))] grid-flow-col items-start gap-4 desktop:auto-cols-auto desktop:grid-flow-row desktop:grid-cols-2 desktop:gap-6">
              {reviews.map((review) => (
                <li key={review.id} className="min-w-0 snap-start">
                  <ReviewCard review={review} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Container>
    </section>
  );
}
