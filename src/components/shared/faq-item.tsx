import { Reveal, Text } from "@/ui-kit";
import { Minus, Plus } from "lucide-react";

export function FaqItem({
  question,
  answer,
  id,
  name,
  initiallyOpen,
}: {
  question: string;
  answer: string;
  id?: string;
  name?: string;
  initiallyOpen?: boolean;
}) {
  return (
    <Reveal as="details" name={name} open={initiallyOpen} className="ui-disclosure group">
      <summary id={id && `faq-trigger-${id}`} className="type-label flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-ink hover:text-brand-text focus-visible:-outline-offset-2 tablet:min-h-16 tablet:px-6">
        <span className="min-w-0 wrap-anywhere">{question}</span>
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-paper-2 text-trust group-open:bg-accent group-open:text-accent-ink">
          <Plus className="size-4 group-open:hidden" />
          <Minus className="hidden size-4 group-open:block" />
        </span>
      </summary>
      <Text id={id && `faq-content-${id}`} variant="body-sm" className="max-w-(--container-readable) px-4 pb-4 text-muted tablet:px-6 tablet:pb-6">
        {answer}
      </Text>
    </Reveal>
  );
}
