import { Container, RevealGroup, SectionHeader } from "@/ui-kit";
import { usePublicContent } from "../../lib/published-content";
import { FaqItem } from "../shared/faq-item";

export function HomeFaqSection() {
  const { data: faqs = [] } = usePublicContent("faq");

  return (
    <section id="faq" aria-labelledby="home-faq-title" className="section-space scroll-mt-20 border-b border-rule bg-paper-2">
      <Container width="readable">
        <SectionHeader
          id="home-faq-title"
          eyebrow="Вопросы и ответы"
          title="Часто задаваемые вопросы"
        />
        <RevealGroup className="divide-y divide-rule rounded-lg border border-rule bg-surface shadow-whisper">
          {faqs.map((faq) => (
            <FaqItem
              key={faq.id}
              id={faq.id}
              question={faq.question}
              answer={faq.answer}
              name="home-faq"
              initiallyOpen={faq.id === "faq-1"}
            />
          ))}
        </RevealGroup>
      </Container>
    </section>
  );
}
