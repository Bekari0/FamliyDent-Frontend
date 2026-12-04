import { Heading, Reveal, Text } from "@/ui-kit";
import type { TreatmentCase } from "../../lib/data/types";
import { BeforeAfterSlider } from "./before-after-slider";

export function TreatmentCaseCard({
  treatmentCase,
  headingLevel = 2,
  showCaseMetadata = false,
}: {
  treatmentCase: TreatmentCase;
  headingLevel?: 2 | 3;
  showCaseMetadata?: boolean;
}) {
  return (
    <Reveal
      as="article"
      className="flex min-w-0 flex-col gap-4 rounded-xl border border-rule bg-surface p-5 shadow-whisper transition-colors hover:border-accent/40 desktop:p-6"
      data-ui-scheme="default"
    >
      {showCaseMetadata && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text as="span" variant="caption" className="rounded-md border border-rule bg-accent-soft px-3 py-1 uppercase text-brand-text">
            {treatmentCase.category}
          </Text>
          <Text as="span" variant="caption" tone="secondary">Цифровая протоколизация</Text>
        </div>
      )}
      <div>
        <Heading level={headingLevel} variant="heading-5" className="mb-2 wrap-anywhere text-ink">
          {treatmentCase.title}
        </Heading>
        <Text variant="body-sm" tone="secondary">
          {treatmentCase.shortDescription}
        </Text>
      </div>
      <BeforeAfterSlider
        beforeImage={treatmentCase.beforeImage}
        afterImage={treatmentCase.afterImage}
        title={treatmentCase.title}
        disclaimer={treatmentCase.disclaimer}
      />
    </Reveal>
  );
}
