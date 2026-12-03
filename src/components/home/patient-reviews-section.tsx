import { usePublishedContent } from "../../lib/published-content";
import { MediaImage } from "../shared/media";
import { Heading, Text } from "@/ui-kit";
import { ArrowRight, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPatientReviews } from "../../lib/data/patient-reviews";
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
      className="flex min-h-52 flex-col justify-between gap-6 rounded-lg bg-surface p-6 text-ink transition-transform duration-300 hover:-translate-y-1 sm:p-7"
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
      <footer className="flex items-end justify-between gap-4">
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
  const [reviews, setReviews] = useState<PatientReview[]>(usePublishedContent("reviews") ?? []);

  useEffect(() => {
    getPatientReviews().then(setReviews);
  }, []);

  const firstColumn = reviews.filter((_, index) => index % 2 === 0);
  const secondColumn = reviews.filter((_, index) => index % 2 !== 0);

  return (
    <section
      aria-labelledby="patient-reviews-title"
      className="bg-paper px-4 section-space sm:px-8"
      data-ui-scheme="default"
    >
      <div className="mx-auto overflow-hidden rounded-xl bg-paper-2 min-[900px]:grid min-[900px]:min-h-[32rem] min-[900px]:max-w-7xl min-[900px]:grid-cols-[minmax(18rem,0.84fr)_minmax(0,1.16fr)]">
        <div className="flex flex-col items-start px-6 py-12 sm:px-10 min-[900px]:px-12 min-[900px]:py-16 min-[1100px]:px-16">
          <Heading
            level={2}
            variant="heading-6"
            id="patient-reviews-title"
            className="uppercase text-brand-text"
          >
            Что говорят наши пациенты?
          </Heading>

          <div className="mt-8 flex flex-wrap items-center gap-5">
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

          <div className="mt-8 flex flex-col gap-2">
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
            className="mt-7 max-w-sm text-pretty text-muted"
          >
            Реальные истории пациентов о лечении, внимании врачей и атмосфере
            Family Dent. Выберите площадку, чтобы посмотреть оригиналы отзывов.
          </Text>

          <Link
            to="/reviews"
            className="type-body-sm group mt-12 inline-flex min-h-11 items-center gap-3 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <span>Изучить все отзывы</span>
            <ArrowRight
              aria-hidden="true"
              className="size-5 transition-transform duration-300 group-hover:translate-x-1"
            />
          </Link>
        </div>

        <div className="border-t border-rule min-[900px]:border-l min-[900px]:border-t-0">
          <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 py-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[900px]:hidden">
            {reviews.map((review) => (
              <div
                key={review.id}
                className="w-[82vw] max-w-sm shrink-0 snap-center"
              >
                <ReviewCard review={review} />
              </div>
            ))}
          </div>

          <div
            role="region"
            aria-label="Отзывы пациентов на картах"
            tabIndex={0}
            className="hidden max-h-[36rem] grid-cols-2 gap-3 overflow-y-auto overscroll-contain p-3 focus-visible:outline-offset-[-3px] min-[900px]:grid"
          >
            <div className="flex flex-col gap-3">
              {firstColumn.map((review, index) => (
                <ReviewCard key={`${review.id}-${index}`} review={review} />
              ))}
            </div>
            <div className="flex flex-col gap-3">
              {secondColumn.map((review, index) => (
                <ReviewCard key={`${review.id}-${index}`} review={review} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
