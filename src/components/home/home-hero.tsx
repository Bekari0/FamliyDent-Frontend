import { Button, Container, Heading, Reveal, Text } from "@/ui-kit";
import { HeroBackground } from "../HeroBackground";
import { CentralLogo } from "../CentralLogo";

interface HomeHeroProps {
  onOpenBooking: () => void;
}

export function HomeHero({ onOpenBooking }: HomeHeroProps) {
  const scrollToBooking = () => {
    const el = document.getElementById("booking");
    if (el) {
      el.scrollIntoView({ behavior: "auto" });
    } else {
      onOpenBooking();
    }
  };

  return (
    <section
      className="relative flex min-h-(--hero-min-height) w-full flex-col justify-center overflow-hidden bg-ink pt-(--hero-y) pb-[calc(var(--hero-y)+var(--space-lg))] text-on-dark"
      data-ui-scheme="inverse"
      aria-labelledby="home-hero-title"
    >
      <HeroBackground />

      <Container className="relative z-10 grid grid-cols-1 items-center gap-4 tablet:grid-cols-2 tablet:gap-10 desktop:grid-cols-3 desktop:gap-6">
        <Reveal className="flex flex-col items-start text-left">
          <Heading level={1} variant="hero" id="home-hero-title" className="text-on-dark">
            Современная
            <br />
            стоматология
            <br />
            для всей семьи
            <br />
          </Heading>

          <Text variant="body-sm" className="mt-4 text-on-dark/70 max-w-sm">
            От первого молочного зуба до сложной имплантации — бережно, точно и
            без спешки.
          </Text>
        </Reveal>

        <div className="relative flex items-center justify-center tablet:col-start-2 tablet:row-[1/3] desktop:col-auto desktop:row-auto">
          <CentralLogo />
        </div>

        <Reveal className="flex w-full min-w-0 flex-col items-start text-left tablet:col-start-1 tablet:row-start-2 desktop:col-auto desktop:row-auto">
          <Heading level={2} className="text-on-dark mb-4 w-full max-w-full">
            <span className="block">Без боли.</span>
            <span className="block">Без спешки.</span>
            <span className="block">Без компромиссов.</span>
          </Heading>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="lg" onClick={scrollToBooking}>
              Записаться
            </Button>
          </div>
        </Reveal>
      </Container>

      {/* Large Bottom Background Watermark positioned at bottom border */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-1/2 w-full -translate-x-1/2 translate-y-[0.12em] overflow-hidden px-4 text-center z-10 select-none pointer-events-none"
      >
        <span className="type-wordmark block text-on-dark/10 uppercase whitespace-nowrap">
          FAMILY DENT<span className="hidden sm:inline"> • ДУШАНБЕ</span>
        </span>
      </div>
    </section>
  );
}
