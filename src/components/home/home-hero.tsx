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
      className="relative isolate flex min-h-(--home-hero-min-height) w-full flex-col justify-center overflow-clip bg-ink pt-(--hero-y) pb-[calc(var(--hero-y)+var(--space-lg))] text-on-dark"
      data-ui-scheme="inverse"
      aria-labelledby="home-hero-title"
    >
      <HeroBackground />

      <Container className="relative z-10 grid grid-cols-1 items-center gap-4 tablet:grid-cols-2 tablet:gap-6 xl:grid-cols-3">
        <Reveal className="flex min-w-0 flex-col items-start">
          <Heading level={1} variant="hero" id="home-hero-title" className="wrap-anywhere text-on-dark">
            Современная
            <br />
            стоматология
            <br />
            для всей семьи
          </Heading>

          <Text variant="body-sm" className="mt-4 text-on-dark/70 max-w-sm">
            От первого молочного зуба до сложной имплантации — бережно, точно и
            без спешки.
          </Text>
        </Reveal>

        <div className="relative min-w-0 tablet:col-start-2 tablet:row-[1/3] xl:col-auto xl:row-auto">
          <CentralLogo />
        </div>

        <Reveal className="flex min-w-0 flex-col items-start gap-4 tablet:col-start-1 tablet:row-start-2 xl:col-auto xl:row-auto">
          <Heading level={2} className="wrap-anywhere text-on-dark">
            <span className="block">Без боли.</span>
            <span className="block">Без спешки.</span>
            <span className="block">Без компромиссов.</span>
          </Heading>

          <Button size="lg" onClick={scrollToBooking}>
            Записаться
          </Button>
        </Reveal>
      </Container>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-[0.12em] px-4 text-center select-none"
      >
        <span className="type-wordmark block text-on-dark/10 uppercase whitespace-nowrap">
          FAMILY DENT<span className="hidden sm:inline"> • ДУШАНБЕ</span>
        </span>
      </div>
    </section>
  );
}
