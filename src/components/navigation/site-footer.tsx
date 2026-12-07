import { Button, Container, Heading, Text } from "@/ui-kit";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { Link } from "react-router-dom";
import { useCookieConsent } from "../shared/cookie-consent";
import { SiteWordmark } from "./site-wordmark";

export function SiteFooter() {
  const { externalContentAllowed, acceptAll, openSettings } =
    useCookieConsent();

  return (
    <footer
      className="w-full border-t border-rule/20 bg-ink py-12 text-paper/70"
      data-ui-scheme="inverse"
    >
      <Container className="flex flex-col gap-8 desktop:gap-10">
        <section
          className="grid overflow-hidden rounded-xl border border-rule/20 bg-ink-2 shadow-xl tablet:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]"
          aria-labelledby="footer-contacts-title"
        >
          <div className="flex min-w-0 flex-col justify-center gap-4 p-5 sm:p-8 tablet:col-start-2 tablet:row-start-1 desktop:p-12">
            <div>
              <Text variant="overline" tone="brand" className="uppercase">
                Два филиала в Душанбе
              </Text>
              <Heading level={2} id="footer-contacts-title" className="mt-2 text-paper">
                FamilyDent
              </Heading>
            </div>
            <Heading level={3} variant="heading-6" className="text-paper">
              Адреса и контакты
            </Heading>
            <address className="flex flex-col gap-3 not-italic">
              <div className="flex items-start gap-3">
                <MapPin
                  className="mt-0.5 size-5 shrink-0 text-accent-2"
                  aria-hidden="true"
                />
                <div className="type-body-sm flex flex-col gap-2 text-paper/85">
                  <a
                    href="https://yandex.ru/maps/org/femili_dent/16415187433/?ll=68.804625%2C38.563358&z=18.74"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-accent-2"
                  >
                    Улица Айни, 45
                  </a>
                  <a
                    href="https://yandex.ru/maps/10318/dushanbe/?ll=68.760865%2C38.548876&mode=poi&poi%5Bpoint%5D=68.760889%2C38.548925&poi%5Buri%5D=ymapsbm1%3A%2F%2Forg%3Foid%3D46274680486&z=21"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-accent-2"
                  >
                    Улица Немат Карабаева, 29
                  </a>
                </div>
              </div>

              <a
                href="tel:+992446606600"
                className="type-body-sm flex items-center gap-3 text-paper/85 transition-colors hover:text-accent-2"
              >
                <Phone
                  className="size-5 shrink-0 text-accent-2"
                  aria-hidden="true"
                />
                <span>+992 446 60 66 00</span>
              </a>
              <a
                href="mailto:info@familydent.tj"
                className="type-body-sm flex items-center gap-3 wrap-anywhere text-paper/85 transition-colors hover:text-accent-2"
              >
                <Mail
                  className="size-5 shrink-0 text-accent-2"
                  aria-hidden="true"
                />
                <span>info@familydent.tj</span>
              </a>
              <div className="type-body-sm flex items-center gap-3 text-paper/85">
                <Clock
                  className="size-5 shrink-0 text-accent-2"
                  aria-hidden="true"
                />
                <span>Пн-Сб: 07:30 – 20:00</span>
              </div>
            </address>
            <Text variant="body-sm" tone="secondary">
              Для посетителей клиники предусмотрена бесплатная парковка.
            </Text>
          </div>

          <div className="relative grid min-h-72 place-items-center overflow-hidden bg-paper-2 tablet:col-start-1 tablet:row-start-1 tablet:min-h-136" data-ui-scheme="default">
            {externalContentAllowed ? (
              <iframe
                title="Яндекс Карта с двумя филиалами Family Dent в Душанбе"
                src="https://yandex.ru/map-widget/v1/?ll=68.782757%2C38.556142&z=13.6&l=map&pt=68.760889%2C38.548925%2Cpm2gnl~68.804625%2C38.563358%2Cpm2gnl"
                width="640"
                height="360"
                className="absolute inset-0 size-full border-0"
                loading="lazy"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <div className="flex w-full max-w-sm flex-col items-center p-5 text-center wrap-anywhere desktop:p-8">
                <span className="grid size-14 place-items-center rounded-full border border-rule bg-paper text-trust shadow-whisper">
                  <MapPin aria-hidden="true" className="size-6" />
                </span>
                <Text variant="heading-3" tone="primary" className="mt-5">
                  Карта доступна с вашего согласия
                </Text>
                <Text variant="body-sm" tone="secondary" className="mt-3">
                  Яндекс Карты могут сохранять сторонние cookie. Разрешите их
                  загрузку, чтобы увидеть оба филиала.
                </Text>
                <Button variant="secondary" size="sm" className="mt-6 px-6 hover:bg-trust" onClick={acceptAll}>
                  Разрешить и показать карту
                </Button>
              </div>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 tablet:grid-cols-2 desktop:grid-cols-3">
          <div className="flex flex-col gap-3 tablet:col-span-2 desktop:col-span-1">
            <Link
              to="/"
              aria-label="Family Dent — главная"
              className="inline-block group focus:outline-none"
            >
              <SiteWordmark />
            </Link>
            <Text variant="body-sm" className="text-paper/60">
              Современная семейная стоматология в Душанбе. Цифровая диагностика,
              лечение под микроскопом и персональная забота о каждом пациенте.
            </Text>
          </div>

          {/* Col 2: Navigation */}
          <nav aria-labelledby="footer-navigation-title" className="flex flex-col gap-2">
            <Heading
              level={2}
              id="footer-navigation-title"
              variant="heading-6"
              className="uppercase text-brand-text mb-2"
            >
              Разделы сайта
            </Heading>
            <Link
              to="/services"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              Услуги клиники
            </Link>
            <Link
              to="/doctors"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              Наши врачи
            </Link>
            <Link
              to="/results"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              Результаты лечения
            </Link>
            <Link
              to="/about"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              О клинике
            </Link>
          </nav>

          {/* Col 3: Patients & Programs */}
          <nav aria-labelledby="footer-patients-title" className="flex flex-col gap-2">
            <Heading
              level={2}
              id="footer-patients-title"
              variant="heading-6"
              className="uppercase text-brand-text mb-2"
            >
              Пациентам
            </Heading>
            <Link
              to="/tourism"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              Стоматологический туризм
            </Link>
            <Link
              to="/reviews"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              Отзывы пациентов
            </Link>
            <Link
              to="/blog"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              Полезные статьи
            </Link>
            <Link
              to="/#faq"
              className="type-caption text-paper/70 hover:text-paper transition-colors"
            >
              Частые вопросы (FAQ)
            </Link>
          </nav>

        </div>

        {/* Copyright and Legal row */}
        <div className="type-caption pt-6 border-t border-rule/20 flex flex-col desktop:flex-row items-center justify-between gap-4 text-paper/60">
          <span>
            © {new Date().getFullYear()} Family Dent. Все права защищены.
          </span>
          <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-2 text-center">
            <Link to="/privacy" className="transition-colors hover:text-paper/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              Политика конфиденциальности
            </Link>
            <span>•</span>
            <button
              type="button"
              onClick={openSettings}
              className="transition-colors hover:text-paper/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Настройки cookie
            </button>
            <span>•</span>
            <span className="hover:text-paper/60 transition-colors">
              Лицензия №12834-ТМ
            </span>
          </div>
        </div>
      </Container>
    </footer>
  );
}
