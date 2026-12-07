import { Heading, Reveal, Text } from "@/ui-kit";
import type { TreatmentCase } from "@familydent/contracts/content-types";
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
  const comparison = (
    <BeforeAfterSlider
      beforeImage={treatmentCase.beforeImage}
      afterImage={treatmentCase.afterImage}
      title={treatmentCase.title}
      disclaimer={treatmentCase.disclaimer}
    />
  );

  return (
    <Reveal
      as="article"
      className={`flex min-w-0 flex-col border border-rule bg-surface ${showCaseMetadata ? "justify-between gap-6 rounded-3xl p-6 shadow-whisper sm:p-7" : "gap-4 rounded-2xl p-5 shadow-card transition-colors hover:border-accent/40"}`}
      data-ui-scheme="default"
    >
      {!showCaseMetadata && comparison}
      <div>
        {showCaseMetadata && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Text as="span" variant="caption" className="min-w-0 rounded-md border border-rule bg-accent-soft px-2.5 py-1 wrap-anywhere uppercase text-brand-text">
              {treatmentCase.category}
            </Text>
            <Text as="span" variant="caption" tone="secondary">Цифровая протоколизация</Text>
          </div>
        )}
        <Heading
          level={headingLevel}
          variant={showCaseMetadata ? "heading-5" : "heading-6"}
          className={`wrap-anywhere text-ink ${showCaseMetadata ? "mb-2" : "mb-1"}`}
        >
          {treatmentCase.title}
        </Heading>
        <Text variant="body-sm" tone="secondary">
          {treatmentCase.shortDescription}
        </Text>
      </div>
      {showCaseMetadata && comparison}
    </Reveal>
  );
}
