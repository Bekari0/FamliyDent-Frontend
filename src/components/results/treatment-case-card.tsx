import { Heading, Reveal, Text } from "@/ui-kit";
import type { TreatmentCase } from "@familydent/contracts/content-types";
import { BeforeAfterSlider } from "./before-after-slider";

export function TreatmentCaseCard({ treatmentCase }: { treatmentCase: TreatmentCase }) {
  return (
    <Reveal
      as="article"
      className="bg-surface border border-rule rounded-2xl p-5 shadow-card flex flex-col gap-4 hover:border-accent/40 transition-colors"
      data-ui-scheme="default"
    >
      <BeforeAfterSlider
        beforeImage={treatmentCase.beforeImage}
        afterImage={treatmentCase.afterImage}
        title={treatmentCase.title}
        disclaimer={treatmentCase.disclaimer}
      />
      <div>
        <Heading level={2} variant="heading-6" className="mb-1 text-ink">
          {treatmentCase.title}
        </Heading>
        <Text variant="body-sm" className="text-muted">
          {treatmentCase.shortDescription}
        </Text>
      </div>
    </Reveal>
  );
}
