import type { ReactNode } from "react";
import { Reveal } from "./motion/reveal";
import { Heading, Text } from "./typography";

export function SectionHeader({
  id,
  eyebrow,
  title,
  description,
  action,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Reveal as="header" className="section-heading-gap flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:justify-between">
      <div className="min-w-0 max-w-(--container-readable)">
        <Text variant="overline" tone="brand" className="mb-2 uppercase">{eyebrow}</Text>
        <Heading level={2} id={id} className="text-balance text-text-primary">{title}</Heading>
        {description && <Text variant="body-sm" tone="secondary" className="mt-2 text-pretty">{description}</Text>}
      </div>
      {action}
    </Reveal>
  );
}
