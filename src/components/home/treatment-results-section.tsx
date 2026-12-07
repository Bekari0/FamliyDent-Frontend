import { buttonClass, Container, RevealGroup, SectionHeader } from "@/ui-kit";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { usePublicContent } from "../../lib/published-content";
import { TreatmentCaseCard } from "../results/treatment-case-card";

export function TreatmentResultsSection() {
  const { data: cases = [] } = usePublicContent("treatmentCases");

  return (
    <section
      className="section-space border-b border-rule bg-paper text-ink"
      data-ui-scheme="default"
      aria-labelledby="featured-results-title"
    >
      <Container>
        <SectionHeader
          id="featured-results-title"
          eyebrow="Клинические кейсы"
          title="Результаты лечения «До / После»"
          description="Перемещайте ползунок влево и вправо для наглядного сравнения эстетических результатов."
          action={
            <Link to="/results" className={buttonClass({ variant: "outline", size: "sm", className: "self-start rounded-xl bg-surface shadow-2xs hover:bg-paper-2 tablet:self-auto" })}>
              Все результаты <ArrowRight aria-hidden="true" />
            </Link>
          }
        />
        <RevealGroup className="grid grid-cols-1 gap-8 tablet:grid-cols-2">
          {cases.slice(0, 2).map((treatmentCase) => (
            <TreatmentCaseCard
              key={treatmentCase.id}
              treatmentCase={treatmentCase}
              headingLevel={3}
              showCaseMetadata
            />
          ))}
        </RevealGroup>
      </Container>
    </section>
  );
}
