import { usePublicContent } from "../../lib/published-content";
import { MediaVideo, MediaImage } from "../shared/media";
import {
  Container,
  IconButton,
  readCssMilliseconds,
  Reveal,
  RevealGroup,
  RevealHeading,
} from "@/ui-kit";
import { useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { ClinicMetric } from "@familydent/contracts/content-types";
import { Pause, Play } from "lucide-react";

const VIDEO_SRC = "/videos/familydent.mp4";
const VIDEO_POSTER = "/images/clinic-exterior-poster.png";
const VIDEO_DELAY_MS = 1200;
const SLOW_CONNECTION_TYPES = ["slow-2g", "2g", "3g"];

export function ClinicMetricsSection() {
  const { data: metrics = [] } = usePublicContent("metrics");
  const [isVideoMounted, setIsVideoMounted] = useState(false);
  const [isVideoVisible, setIsVideoVisible] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoPaused, setVideoPaused] = useState(false);
  const [saveData, setSaveData] = useState(false);
  const [effectiveType, setEffectiveType] = useState<string | undefined>(
    undefined,
  );
  const presentationRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isInView = useInView(presentationRef, { once: false, amount: 0.25 });
  const shouldReduceMotion = useReducedMotion();
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const connection = (
      navigator as Navigator & {
        connection?: EventTarget & {
          saveData?: boolean;
          effectiveType?: string;
        };
      }
    ).connection;
    const updateConnectionState = () => {
      setSaveData(connection?.saveData === true);
      setEffectiveType(connection?.effectiveType);
    };

    updateConnectionState();

    connection?.addEventListener("change", updateConnectionState);

    return () => {
      connection?.removeEventListener("change", updateConnectionState);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const isSlowConnection = effectiveType
    ? SLOW_CONNECTION_TYPES.includes(effectiveType)
    : false;
  const shouldLoadVideo = !saveData && !isSlowConnection && !shouldReduceMotion;

  useEffect(() => {
    if (!shouldLoadVideo || !isInView || isVideoMounted) return;

    timeoutRef.current = window.setTimeout(() => {
      setIsVideoMounted(true);
    }, VIDEO_DELAY_MS);

    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, [isInView, isVideoMounted, shouldLoadVideo, videoError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const updatePlayback = () => {
      if (isInView && shouldLoadVideo && !videoPaused && !document.hidden)
        void video.play().catch(() => {});
      else video.pause();
    };
    updatePlayback();
    document.addEventListener("visibilitychange", updatePlayback);
    return () => {
      document.removeEventListener("visibilitychange", updatePlayback);
      video.pause();
    };
  }, [isInView, isVideoMounted, shouldLoadVideo, videoError, videoPaused]);

  return (
    <section
      ref={presentationRef}
      aria-labelledby="clinic-presentation-title"
      className="relative isolate flex min-h-(--clinic-presentation-min-height) flex-col justify-between gap-12 bg-ink pt-(--section-y-compact) pb-[max(var(--section-y-compact),calc(var(--control-height-md)+var(--space-md)))] text-on-dark"
      data-ui-scheme="inverse"
    >
      <MediaImage
        src={VIDEO_POSTER}
        alt=""
        loading="lazy"
        decoding="async"
        fetchPriority="low"
        className="pointer-events-none absolute inset-0 -z-10 size-full object-cover"
      />
      {shouldLoadVideo && isVideoMounted && !videoError && (
        <MediaVideo
          ref={videoRef}
          autoPlay={!videoPaused}
          muted
          loop
          playsInline
          aria-hidden="true"
          preload="none"
          poster={VIDEO_POSTER}
          src={VIDEO_SRC}
          onCanPlay={() => setIsVideoVisible(true)}
          onLoadedData={() => setIsVideoVisible(true)}
          onError={() => setVideoError(true)}
          className={`pointer-events-none absolute inset-0 -z-10 size-full object-cover motion-safe:transition-opacity motion-safe:duration-600 ${isVideoVisible ? "opacity-100" : "opacity-0"}`}
        />
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-overlay/30" />

      <Container as="header">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4 sm:mb-5">
          <Reveal
            as="span"
            className="type-overline rounded-pill bg-surface/10 px-3 py-1 uppercase text-on-dark/90 backdrop-blur-md sm:px-3.5 sm:py-1.5"
          >
            О КЛИНИКЕ
          </Reveal>
          <span className="type-overline hidden uppercase text-on-dark/65 sm:inline">
            ABOUT US
          </span>
        </div>
        <RevealHeading
          level={2}
          variant="heading-3"
          id="clinic-presentation-title"
          className="max-w-[660px] wrap-anywhere drop-shadow-sm"
        >
          Раскройте совершенство. <br />
          Откройте для себя стандарт{" "}
          <span className="font-bold text-accent-soft">Family Dent</span>.
        </RevealHeading>
        <Reveal as="p" className="type-body-sm mt-3 max-w-[540px] text-on-dark/80 drop-shadow-sm sm:mt-4">
          В Family Dent мы верим, что ваша улыбка заслуживает экспертной
          заботы и безупречного качества. Наша команда докторов с
          международной сертификацией предлагает премиальный комфорт в
          сочетании с передовой цифровой 3D-диагностикой.
        </Reveal>
      </Container>

      {metrics.length > 0 && (
        <Container>
          <RevealGroup as="dl" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3 sm:gap-4 desktop:gap-5">
            {metrics.map((metric) => (
              <StatGlassCard
                key={metric.id}
                metric={metric}
                shouldReduceMotion={!!shouldReduceMotion}
              />
            ))}
          </RevealGroup>
        </Container>
      )}

      {shouldLoadVideo && isVideoVisible && !videoError && (
        <IconButton
          className="absolute right-4 bottom-2 bg-ink/80 text-paper hover:bg-ink"
          aria-label={videoPaused ? "Возобновить фоновое видео" : "Приостановить фоновое видео"}
          onClick={() => setVideoPaused(value => !value)}
        >
          {videoPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
        </IconButton>
      )}
    </section>
  );
}

interface StatGlassCardProps {
  metric: ClinicMetric;
  shouldReduceMotion: boolean;
}

function StatGlassCard({ metric, shouldReduceMotion }: StatGlassCardProps) {
  const countRef = useRef<HTMLElement>(null);
  const isInView = useInView(countRef, { once: true });
  const [displayValue, setDisplayValue] = useState(metric.value);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplayValue(metric.value);
      return;
    }

    if (!isInView) return;

    let startTime: number | null = null;
    const duration = readCssMilliseconds("--motion-count-duration");
    if (duration <= 0) {
      setDisplayValue(metric.value);
      return;
    }
    let animFrame: number;
    const target = metric.value;

    const animate = (currentTime: number) => {
      if (startTime === null) startTime = currentTime;
      const progress = Math.min((currentTime - startTime) / duration, 1);

      // Smooth easeOutExpo for natural deceleration towards the target
      const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const currentVal = Math.floor(easeProgress * target);

      setDisplayValue(currentVal);

      if (progress < 1) {
        animFrame = requestAnimationFrame(animate);
      } else {
        setDisplayValue(target);
      }
    };

    animFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrame);
  }, [isInView, metric.value, shouldReduceMotion]);

  return (
    <Reveal className="flex min-w-0 flex-col gap-3 rounded-2xl border border-on-dark/15 bg-surface/10 p-4 text-on-dark shadow-xl backdrop-blur-md hover:border-on-dark/25 hover:bg-surface/15 motion-safe:transition motion-safe:duration-300 motion-safe:hover:-translate-y-0.5 sm:p-6">
      <dt className="type-heading-6 wrap-anywhere text-on-dark/80">{metric.label}</dt>
      <dd ref={countRef} className="type-heading-2 order-first wrap-anywhere">
        {metric.prefix && <span className="type-heading-3 mr-1">{metric.prefix}</span>}
        <span aria-hidden="true">{shouldReduceMotion ? metric.value : displayValue}</span>
        <span className="sr-only">{metric.value}</span>
        <span className="type-heading-3 ml-1 text-accent-soft">{metric.suffix}</span>
      </dd>
    </Reveal>
  );
}
