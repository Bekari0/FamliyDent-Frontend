import { MediaImage } from "../shared/media";
import { Text } from "@/ui-kit";
import { useState, type KeyboardEvent, type PointerEvent } from "react";

interface BeforeAfterSliderProps {
  beforeImage: string;
  afterImage: string;
  title?: string;
  disclaimer?: string;
}

export function BeforeAfterSlider({
  beforeImage,
  afterImage,
  title = "Сравнение результата до и после",
  disclaimer = "Результат лечения индивидуален и зависит от клинической ситуации.",
}: BeforeAfterSliderProps) {
  const [position, setPosition] = useState(50);

  const updatePosition = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) setPosition(Math.max(0, Math.min(100, (event.clientX - left) / width * 100)));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      setPosition((prev) => Math.max(0, prev - 5));
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      setPosition((prev) => Math.min(100, prev + 5));
    } else if (e.key === "Home") {
      setPosition(0);
    } else if (e.key === "End") {
      setPosition(100);
    }
  };

  return (
    <figure className="flex w-full flex-col gap-2">
      <div
        role="slider"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        aria-label={title}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          updatePosition(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) updatePosition(event);
        }}
        onKeyDown={handleKeyDown}
        className="relative aspect-4/3 w-full cursor-ew-resize touch-pan-y overflow-hidden rounded-2xl border border-rule bg-ink shadow-md select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        data-ui-scheme="inverse"
      >
        {/* Underneath image: AFTER */}
        <MediaImage
          src={afterImage}
          alt="Результат после лечения"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />

        <MediaImage
          src={beforeImage}
          alt="До лечения"
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute inset-0 size-full object-cover"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        />

        {/* Divider line and handle */}
        <div
          className="absolute top-0 bottom-0 w-1 bg-accent pointer-events-none shadow-glow"
          style={{ left: `${position}%` }}
        >
          <div
            className="type-caption absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-surface border-2 border-accent flex items-center justify-center shadow-lg text-ink"
            data-ui-scheme="default"
          >
            ↔
          </div>
        </div>

        {/* Text Badges */}
        <div
          className="type-overline absolute top-3 left-3 bg-ink/75 backdrop-blur-md px-2.5 py-1 rounded-lg text-paper uppercase border border-on-dark/20 pointer-events-none shadow-sm"
          data-ui-scheme="inverse"
        >
          До
        </div>
        <div
          className="type-overline absolute top-3 right-3 bg-ink/75 backdrop-blur-md px-2.5 py-1 rounded-lg text-brand-text uppercase border border-accent/30 pointer-events-none shadow-sm"
          data-ui-scheme="inverse"
        >
          После
        </div>
      </div>

      <Text as="figcaption" variant="caption" className="px-1 text-muted italic">
        {disclaimer}
      </Text>
    </figure>
  );
}
