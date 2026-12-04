import { Container, Heading, Reveal, Text } from "@/ui-kit";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { EditorialPageHero } from "../components/shared/editorial-page-hero";

export function ContactsPage() {
  return (
    <div
      className="w-full flex flex-col min-h-screen bg-paper text-ink"
      data-ui-scheme="default"
    >
      <EditorialPageHero
        badge="Связь с нами"
        title="Контакты клиники Family Dent"
        description="Мы находимся в самом центре Душанбе. Запишитесь на прием удобным для вас способом."
      />

      <Container
        width="content"
        className="my-8 grid grid-cols-1 gap-8 tablet:grid-cols-2"
      >
        <Reveal
          className="bg-surface border border-rule rounded-xl p-5 shadow-card desktop:p-8 flex flex-col gap-6"
          data-ui-scheme="default"
        >
          <Heading level={2} variant="heading-4" className="text-ink mb-2">
            Наш адрес и часы работы
          </Heading>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-brand-text flex items-center justify-center flex-shrink-0">
              <MapPin className="size-5" aria-hidden="true" />
            </div>
            <address className="min-w-0 not-italic">
              <span className="type-overline uppercase text-brand-text block">
                Адреса филиалов
              </span>
              <Text id="ayni" variant="body-sm" className="text-ink">
                Улица Айни, 45
              </Text>
              <Text id="molodezhny" variant="body-sm" className="text-ink mt-1">
                Улица Немат Карабаева, 29
              </Text>
            </address>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-brand-text flex items-center justify-center flex-shrink-0">
              <Phone className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="type-overline uppercase text-brand-text block">
                Телефон
              </span>
              <a
                href="tel:+992446606600"
                className="type-body-sm break-words text-ink hover:text-brand-text"
              >
                +992 446 60 66 00
              </a>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-brand-text flex items-center justify-center flex-shrink-0">
              <Clock className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="type-overline uppercase text-brand-text block">
                График работы
              </span>
              <Text variant="body-sm" className="text-ink">
                Понедельник – Суббота: 08:00 – 20:00
              </Text>
              <Text variant="body-sm" className="text-muted">
                Воскресенье: по предварительной записи
              </Text>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-brand-text flex items-center justify-center flex-shrink-0">
              <Mail className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="type-overline uppercase text-brand-text block">
                Email
              </span>
              <a
                href="mailto:info@familydent.tj"
                className="type-body-sm break-words text-ink hover:text-brand-text"
              >
                info@familydent.tj
              </a>
            </div>
          </div>
        </Reveal>

        <Reveal
          className="bg-surface border border-rule rounded-xl p-5 shadow-card desktop:p-8 flex flex-col items-center justify-center text-center relative overflow-hidden"
          data-ui-scheme="default"
        >
          <MapPin className="mb-3 size-12 text-brand-text motion-safe:animate-bounce" aria-hidden="true" />
          <Heading level={2} variant="heading-5" className="text-ink mb-1">
            Клиника на карте Душанбе
          </Heading>
          <Text variant="body-sm" className="text-muted max-w-xs">
            Удобный подъезд и собственная бесплатная парковка для пациентов
            клиники.
          </Text>
        </Reveal>
      </Container>
    </div>
  );
}
