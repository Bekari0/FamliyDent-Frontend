import { Reveal, Text } from "@/ui-kit";
import { Minus, Plus } from "lucide-react";

export function FaqItem({
  question,
  answer,
  id,
  name,
  initiallyOpen,
  appearance = "panel",
}: {
  question: string;
  answer: string;
  id?: string;
  name?: string;
  initiallyOpen?: boolean;
  appearance?: "panel" | "line";
}) {
  const isLine = appearance === "line";

  return (
    <Reveal as="details" name={name} open={initiallyOpen} className="ui-disclosure group">
      <summary
        id={id && `faq-trigger-${id}`}
        className={`flex cursor-pointer list-none items-center justify-between py-3 text-ink hover:text-brand-text focus-visible:-outline-offset-2 ${isLine ? "type-label min-h-18 gap-8 tablet:min-h-20" : "type-body-sm min-h-14 gap-4 px-4 tablet:min-h-16 tablet:px-6"}`}
      >
        <span className="min-w-0 wrap-anywhere">{question}</span>
        {isLine ? (
          <Text as="span" variant="label" aria-hidden="true" className="shrink-0 text-trust group-open:rotate-45">+</Text>
        ) : (
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-paper-2 text-trust group-open:bg-accent group-open:text-accent-ink">
            <Plus className="size-4 group-open:hidden" />
            <Minus className="hidden size-4 group-open:block" />
          </span>
        )}
      </summary>
      <Text
        id={id && `faq-content-${id}`}
        variant={isLine ? "body" : "body-sm"}
        className={`max-w-3xl text-muted ${isLine ? "pb-6" : "px-4 pb-4 tablet:px-6 tablet:pb-6"}`}
      >
        {answer}
      </Text>
    </Reveal>
  );
}
