import { usePublicContent } from "../lib/published-content";
import { MediaImage } from "../components/shared/media";
import { ConsultationDialog, ConsultationForm } from "../components/tourism/consultation";
import {
  Container,
  Heading,
  IconButton,
  Reveal,
  RevealHeading,
  Text,
} from "@/ui-kit";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardCheck,
  Pause,
  Play,
  Route,
} from "lucide-react";
import {
  AnimatePresence,
  m as motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./tourism-page.css";

const MotionMediaImage = motion.create(MediaImage);
const comparisonCell = "border-b border-paper/14 px-3 py-[0.95rem] text-right whitespace-nowrap tablet:px-4 tablet:py-[1.15rem]";

const introCard = "flex min-h-34 items-center rounded-lg px-[clamp(1.25rem,3vw,2rem)] text-ink transition-transform duration-(--dur-long) ease-(--ease-out) hover:[transform:translateY(-0.3rem)] motion-reduce:transition-none motion-reduce:hover:[transform:none] tablet:min-h-40";

const heroSlides = [
  {
    image: "/images/tourism/hero-dushanbe.jpg",
    eyebrow: "Столица Таджикистана",
    title: "Душанбе",
    description:
      "Современная столица у подножия гор — отправная точка путешествия и место, где вас ждёт Family Dent.",
  },
  {
    image: "/images/tourism/hero-iskanderkul.jpg",
    eyebrow: "Фанские горы",
    title: "Искандеркуль",
    description:
      "Бирюзовое горное озеро среди скалистых вершин и один из самых узнаваемых природных символов страны.",
  },
  {
    image: "/images/tourism/hero-karakul.jpg",
    eyebrow: "Восточный Памир",
    title: "Озеро Каракуль",
    description:
      "Высокогорное озеро, окружённое суровыми памирскими ландшафтами и заснеженными хребтами.",
  },
  {
    image: "/images/tourism/hero-sughd.jpg",
    eyebrow: "Север Таджикистана",
    title: "Согдийская область",
    description:
      "Древние города, крепости и культурное наследие одного из самых исторически насыщенных регионов страны.",
  },
  {
    image: "/images/tourism/hero-fann.jpg",
    eyebrow: "Сердце горного Таджикистана",
    title: "Фанские горы",
    description:
      "Альпийские озёра, снежные вершины и маршруты для настоящего путешествия среди дикой природы.",
  },
] as const;

const treatmentDirections = [
  { title: "Протезирование зубов", icon: "/icons/tourism-treatment-1.svg?v=3" },
  { title: "Имплантация", icon: "/icons/tourism-treatment-2.svg?v=3" },
  {
    title: "Эстетическая стоматология",
    icon: "/icons/tourism-treatment-2.svg?v=3",
  },
  {
    title: "Лечение корневых каналов",
    icon: "/icons/tourism-treatment-4.svg?v=3",
  },
  { title: "Ортодонтия", icon: "/icons/tourism-treatment-5.svg?v=3" },
  {
    title: "Профессиональная гигиена и отбеливание",
    icon: "/icons/tourism-treatment-6.svg?v=3",
  },
] as const;

const treatmentDurations = [
  ["Отбеливание", "1 день"],
  ["Профессиональная гигиена", "1 день"],
  ["Лечение кариеса", "1–3 дня"],
  ["Виниры", "5–7 дней"],
  ["Коронки", "5–7 дней"],
  ["Имплантация", "Индивидуально"],
  ["All-on-4 / All-on-6", "Индивидуально"],
  ["Полная реабилитация", "Индивидуально"],
] as const;

const tourServices = [
  "Предварительная онлайн-консультация",
  "Анализ КТ или рентгена",
  "Предварительный план лечения",
  "Расчёт стоимости",
  "Планирование визитов",
  "Подбор отеля",
  "Трансфер из аэропорта",
  "Трансфер между отелем и клиникой",
  "Сопровождение координатора",
  "Языковая поддержка",
  "Стоматологическое лечение",
  "Рекомендации перед возвращением домой",
  "Дистанционная связь после лечения",
] as const;

const tourismFaq = [
  [
    "Нужно ли приезжать на консультацию до лечения?",
    "Нет. Предварительную консультацию можно пройти онлайн. Отправьте фотографии, КТ или панорамный снимок, если они у вас есть. Окончательный план утверждается после очной диагностики.",
  ],
  [
    "Можно ли узнать стоимость лечения до приезда?",
    "Да. После изучения медицинских материалов мы предоставим предварительный расчёт. Окончательная стоимость определяется после очной диагностики.",
  ],
  [
    "Сколько дней нужно провести в Душанбе?",
    "Это зависит от вида и объёма лечения. После изучения вашего случая мы составим индивидуальный график.",
  ],
  [
    "Помогаете ли вы с отелем и трансфером?",
    "Да. Мы можем помочь подобрать проживание и по предварительной договорённости организовать трансфер из аэропорта, между отелем и клиникой и обратно.",
  ],
  [
    "На каком языке можно общаться?",
    "Коммуникация доступна на русском, таджикском, английском и узбекском языках. При необходимости поможем организовать дополнительную языковую поддержку.",
  ],
  [
    "Что делать после возвращения домой?",
    "Свяжитесь с координатором Family Dent. Мы остаёмся на связи для дистанционной консультации и контроля состояния.",
  ],
  [
    "Как забронировать лечение?",
    "Оставьте заявку на сайте или напишите в WhatsApp. Координатор свяжется с вами и расскажет о следующих шагах.",
  ],
] as const;

export function TourismPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activeHeroSlide, setActiveHeroSlide] = useState(0);
  const [slidesPaused, setSlidesPaused] = useState(false);
  const { data: services = [], status: servicesStatus } = usePublicContent("services");
  const servicesLoading = servicesStatus === "loading";
  const { data: comparison = [] } = usePublicContent("tourismComparison");
  const { data: packages = [] } = usePublicContent("tourismPackages");
  const { data: places = [] } = usePublicContent("tourismPlaces");
  const { data: roadmap = [] } = usePublicContent("tourismRoadmap");
  const heroRef = useRef<HTMLElement>(null);
  const roadmapRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const { scrollYProgress: roadmapProgress } = useScroll({
    target: roadmapRef,
    offset: ["start 0.8", "end 0.45"],
  });
  const heroScale = useTransform(heroProgress, [0, 1], [1, 1.07]);
  const heroTextY = useTransform(heroProgress, [0, 1], [0, -64]);
  const lineScale = useTransform(roadmapProgress, [0, 1], [0, 1]);
  const activeSlide = heroSlides[activeHeroSlide];

  useEffect(() => {
    if (reduceMotion || slidesPaused) return;
    const interval = window.setInterval(
      () => {
        if (!document.hidden)
          setActiveHeroSlide((current) => (current + 1) % heroSlides.length);
      },
      6500,
    );
    return () => window.clearInterval(interval);
  }, [reduceMotion, slidesPaused]);

  return (
    <div className="tourism-page overflow-clip bg-paper text-ink">
      <section
        ref={heroRef}
        className="relative flex min-h-(--hero-min-height) items-end overflow-hidden bg-ink py-(--hero-y) text-paper"
        aria-labelledby="tourism-title"
      >
        <AnimatePresence initial={false} mode="sync">
          <MotionMediaImage
            key={activeSlide.image}
            className="absolute inset-0 size-full origin-center object-cover max-tablet:object-[62%_center]"
            style={reduceMotion ? undefined : { scale: heroScale }}
            src={activeSlide.image}
            width="1536"
            height="1024"
            fetchPriority={activeHeroSlide === 0 ? "high" : "auto"}
            decoding="async"
            alt=""
            initial={reduceMotion ? false : { opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 1.1 },
              scale: { duration: 6.5, ease: "linear" },
            }}
          />
        </AnimatePresence>
        <div className="tourism-hero__overlay pointer-events-none absolute inset-0" aria-hidden="true" />
        <motion.div
          style={reduceMotion ? undefined : { y: heroTextY }}
          className="relative z-1 mx-[max(var(--page-gutter),calc((100vw-var(--container-max))/2))] w-[calc(100%-2*var(--page-gutter))] tablet:max-w-248"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeHeroSlide}
              initial={reduceMotion ? false : { opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            >
              <Text variant="overline" className="uppercase">
                {activeSlide.eyebrow}
              </Text>
              <Heading level={1} id="tourism-title" className="mt-4 mb-6 max-w-240 text-balance tablet:mt-5 tablet:mb-8">
                {activeSlide.title}
              </Heading>
              <Text variant="body" className="max-w-140 text-paper/80">
                {activeSlide.description}
              </Text>
            </motion.div>
          </AnimatePresence>
        </motion.div>
        {!reduceMotion && (
          <IconButton
            className="absolute bottom-4 right-4 z-20 bg-ink/80 text-paper"
            aria-label={slidesPaused ? "Продолжить смену слайдов" : "Приостановить смену слайдов"}
            onClick={() => setSlidesPaused(value => !value)}
          >
            {slidesPaused ? <Play aria-hidden="true" size={18} /> : <Pause aria-hidden="true" size={18} />}
          </IconButton>
        )}
      </section>

      <section
        id="intro"
        className="section-space bg-(image:--gradient-dark) text-paper"
        aria-labelledby="borderless-title"
      >
        <Container className="flex flex-col gap-[clamp(var(--space-xl),5vw,4.5rem)]">
          <Reveal className="tablet:text-center">
            <Text variant="overline" className="uppercase text-accent-2">
              Стоматология без границ
            </Text>
            <Heading level={2} id="borderless-title" className="mt-4 text-balance">
              <span className="text-accent-2">Лечение продумано.</span>
              <br />
              Путешествие — тоже.
            </Heading>
            <Text variant="body" className="mt-5 max-w-3xl text-pretty text-paper/68 tablet:mx-auto">
              Family Dent помогает собрать визит в Душанбе в понятный маршрут:
              от первого сообщения и подготовки снимков до очной диагностики и
              связи после приёма.
            </Text>
          </Reveal>

          <div className="mx-auto grid w-full max-w-232 grid-cols-1 gap-3 tablet:grid-cols-[1fr_1fr] tablet:grid-rows-[minmax(18rem,1.35fr)_minmax(10rem,0.65fr)]">
            <Reveal as="figure" className="tourism-borderless__photo group relative overflow-hidden rounded-lg bg-ink-2 max-tablet:aspect-4/5 max-tablet:min-h-0 tablet:min-h-72">
              <MediaImage
                className="size-full object-cover contrast-103 saturate-86 transition-transform duration-900 ease-(--ease-out) group-hover:scale-[1.035] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                src="/images/clinic-exterior-poster.png"
                width="1536"
                height="882"
                loading="lazy"
                alt="Клиника Family Dent в центре Душанбе"
              />
              <figcaption className="absolute inset-x-6 bottom-6 z-1 flex flex-col gap-[0.35rem]">
                <Text as="span" variant="overline" className="uppercase text-accent-2">Вас сопровождает</Text>
                <Text as="strong" variant="heading-3">
                  Персональный
                  <br />
                  координатор
                </Text>
              </figcaption>
            </Reveal>

            <Reveal
              className={`${introCard} gap-5 bg-paper py-[clamp(1.25rem,3vw,2rem)]`}
              delay={0.06}
            >
              <Route className="size-8 shrink-0 text-accent" aria-hidden="true" />
              <div className="flex flex-col gap-[0.45rem]">
                <Text as="span" variant="overline" className="uppercase text-brand-strong">План поездки</Text>
                <Text as="strong" variant="heading-4" className="text-balance">Согласуем визиты с вашим маршрутом</Text>
              </div>
            </Reveal>

            <Reveal
              className={`${introCard} gap-5 bg-accent-soft py-6 tablet:col-start-1`}
              delay={0.1}
            >
              <ClipboardCheck className="size-8 shrink-0 text-accent" aria-hidden="true" />
              <div className="flex flex-col gap-[0.45rem]">
                <Text as="span" variant="overline" className="uppercase text-brand-strong">До и после приёма</Text>
                <Text as="strong" variant="heading-4" className="text-balance">Остаёмся на связи по плану лечения</Text>
              </div>
            </Reveal>

            <Reveal
              className={`${introCard} gap-[clamp(var(--space-md),2vw,var(--space-lg))] bg-paper-3 py-[clamp(1.25rem,3vw,2rem)] tablet:col-start-2 tablet:row-start-2`}
              delay={0.14}
            >
              <CalendarCheck className="size-10 shrink-0 text-accent" aria-hidden="true" />
              <div className="flex min-w-0 flex-col gap-[0.45rem]">
                <Text as="span" variant="overline" className="uppercase text-brand-strong">Family Dent</Text>
                <Text as="strong" variant="body" className="max-w-88 text-balance">
                  Работаем в Душанбе
                  <br />с 2018 года
                </Text>
                <Text as="small" variant="body" className="mt-[0.2rem] text-muted">
                  Два адреса в столице
                </Text>
              </div>
            </Reveal>
          </div>
        </Container>
      </section>

      <section className="section-space bg-paper-2" aria-labelledby="services-title">
        <Container className="grid grid-cols-1 gap-14 desktop:grid-cols-[minmax(18rem,5fr)_minmax(0,7fr)] desktop:gap-[clamp(3rem,8vw,var(--space-4xl))]">
          <div className="flex flex-col items-start">
            <Text
              variant="overline"
              className="uppercase text-trust"
            >
              Направления лечения
            </Text>
            <RevealHeading level={2} id="services-title" className="mt-5 max-w-xl text-balance">
              Рекомендуемые процедуры
            </RevealHeading>
            <Text variant="body" className="mt-6 max-w-120 text-muted">
              От эстетической до функциональной стоматологии — подберём решение
              после диагностики и составим понятный план лечения.
            </Text>
          </div>
          <ul role="list" className="list-none border-t border-rule-2 tablet:max-desktop:ml-[clamp(0rem,7vw,5rem)]">
            {treatmentDirections.map((item) => (
              <li key={item.title} className="group grid min-h-22 w-full grid-cols-[3.5rem_minmax(0,1fr)_3rem] items-center gap-4 border-b border-rule-2 py-4 tablet:min-h-26 tablet:grid-cols-[5rem_minmax(0,1fr)_3.5rem] tablet:gap-[clamp(var(--space-md),3vw,var(--space-xl))]">
                <span
                  className="tourism-service__icon block size-12 bg-accent transition-transform duration-(--dur-long) group-hover:-translate-y-[0.15rem] tablet:size-16"
                  style={
                    {
                      "--tourism-service-icon": `url("${item.icon}")`,
                    } as CSSProperties
                  }
                  aria-hidden="true"
                />
                <RevealHeading level={3}>{item.title}</RevealHeading>
                <button
                  type="button"
                  className="grid size-12 cursor-pointer place-items-center rounded-full border border-rule-2 bg-transparent text-muted transition-[color,border-color,background,translate] duration-(--dur-short) group-hover:translate-x-[0.2rem] group-hover:border-accent group-hover:bg-accent group-hover:text-accent-ink tablet:size-13"
                  onClick={() => setDialogOpen(true)}
                  aria-label={`Обсудить направление: ${item.title}`}
                >
                  <ArrowRight className="w-[1.2rem]" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section
        className="section-space bg-ink text-paper"
        aria-labelledby="comparison-title"
      >
        <Container>
          <div className="grid grid-cols-1 items-end gap-6 tablet:gap-[clamp(3rem,8vw,var(--space-4xl))] desktop:grid-cols-[minmax(0,7fr)_minmax(20rem,4fr)]">
            <div>
              <Text variant="overline" className="uppercase">
                Ориентир по стоимости
              </Text>
              <RevealHeading level={2} id="comparison-title" className="mt-4">
                Сравните —<br />и считайте всю поездку.
              </RevealHeading>
            </div>
            <Text variant="body" className="text-paper/66">
              Диапазоны из презентации Family Dent показывают порядок цен в
              долларах США. Это не публичная оферта: точная стоимость зависит от
              диагноза, материалов и плана врача.
            </Text>
          </div>
          <div
            className="mt-12 w-[calc(100%+1rem)] overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus tablet:mt-16 tablet:w-full"
            tabIndex={0}
            role="region"
            aria-label="Прокручиваемая таблица сравнения цен"
          >
            <table className="type-body-sm w-full min-w-208 border-collapse tablet:min-w-240">
              <caption className="sr-only">Сравнение стоимости стоматологических услуг</caption>
              <thead>
                <tr>
                  <th scope="col" className={`${comparisonCell} type-overline uppercase text-paper/58 first:text-left`}>Услуга</th>
                  <th scope="col" className={`${comparisonCell} type-overline bg-accent/10 uppercase text-accent-2`}>
                    Таджикистан
                  </th>
                  <th scope="col" className={`${comparisonCell} type-overline uppercase text-paper/58`}>Россия</th>
                  <th scope="col" className={`${comparisonCell} type-overline uppercase text-paper/58`}>Казахстан</th>
                  <th scope="col" className={`${comparisonCell} type-overline uppercase text-paper/58`}>Европа</th>
                  <th scope="col" className={`${comparisonCell} type-overline uppercase text-paper/58`}>США</th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((row) => (
                  <tr key={row.service}>
                    <th scope="row" className={`${comparisonCell} type-body first:text-left`}>{row.service}</th>
                    <td className={`${comparisonCell} bg-accent/10 text-accent-2`}>{row.tajikistan}</td>
                    <td className={comparisonCell}>{row.russia}</td>
                    <td className={comparisonCell}>{row.kazakhstan}</td>
                    <td className={comparisonCell}>{row.europe}</td>
                    <td className={comparisonCell}>{row.usa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Text variant="caption" className="mt-4 text-paper/50">
            Цены ориентировочные и приведены для сравнения. Финальную смету врач
            формирует после диагностики.
          </Text>
        </Container>
      </section>

      <section className="section-space bg-paper-2" aria-labelledby="packages-title">
        <Container>
          <div className="grid grid-cols-1 gap-6 tablet:grid-cols-[3fr_8fr] tablet:gap-12">
            <Text
              variant="overline"
              className="uppercase text-trust"
            >
              Готовые форматы поездки
            </Text>
            <div>
              <RevealHeading level={2} id="packages-title">
                Выберите ритм.
                <br />
                Маршрут уточним вместе.
              </RevealHeading>
              <Text variant="body" className="mt-6 max-w-152 text-muted">
                Пакет задаёт длительность и логику поездки, но не заменяет
                медицинский план.
              </Text>
            </div>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-4 border-y border-rule-2 py-6 tablet:grid-cols-[3fr_8fr] tablet:gap-12">
            <Text variant="body" className="uppercase text-trust">Если вы уже в Таджикистане</Text>
            <ul role="list" className="tourism-local-options type-body-sm grid list-none gap-x-8 gap-y-3 text-muted tablet:flex tablet:flex-wrap">
              <li>Консультация + диагностика</li>
              <li>Диагностика + профессиональная чистка</li>
              <li>Диагностика + чистка + лечение кариеса</li>
            </ul>
          </div>
          <ul role="list" className="mt-8 list-none border-t border-rule-2">
            {packages.map((item, index) => (
              <Reveal
                as="li"
                key={item.number}
                className="group relative isolate mt-4 grid min-h-56 grid-cols-[2.5rem_1fr_3rem] items-center gap-x-4 gap-y-3 overflow-hidden bg-ink py-6 text-paper tablet:grid-cols-[3rem_minmax(12rem,2fr)_7rem_3rem] tablet:gap-[clamp(var(--space-md),3vw,3rem)] tablet:px-[clamp(var(--space-lg),3vw,3rem)] tablet:py-10 desktop:grid-cols-[4rem_minmax(14rem,2fr)_minmax(7rem,1fr)_minmax(18rem,2fr)_3rem]"
                data-ui-scheme="inverse"
                delay={index * 0.06}
              >
                <MediaImage
                  className="absolute inset-0 -z-2 size-full object-cover contrast-108 saturate-78 transition-transform duration-900 ease-(--ease-out) group-hover:scale-[1.035]"
                  src={item.image}
                  width="991"
                  height="661"
                  loading="lazy"
                  alt={item.imageAlt}
                />
                <span className="tourism-package__scrim pointer-events-none absolute inset-0 -z-1" aria-hidden="true" />
                <Text as="span" variant="overline" className="text-accent-2" aria-hidden="true">{item.number}</Text>
                <div>
                  <Text variant="body" className="mb-[0.4rem] uppercase text-text-secondary">{item.audience}</Text>
                  <Heading level={3}>{item.name}</Heading>
                </div>
                <Text as="strong" variant="label" className="text-brand-text max-tablet:col-start-2">{item.duration}</Text>
                <Text variant="body" className="text-paper/78 max-tablet:col-[2/4] tablet:max-desktop:col-[2/5]">
                  {item.description}
                </Text>
                <button
                  type="button"
                  className="grid size-12 cursor-pointer place-items-center rounded-full border border-paper/48 bg-ink/35 text-paper transition-[background,color,translate] duration-(--dur-short) hover:translate-x-[0.2rem] hover:bg-ink max-tablet:col-start-3 max-tablet:row-[1/3]"
                  onClick={() => setDialogOpen(true)}
                  aria-label={`Обсудить пакет ${item.name}`}
                >
                  <ArrowRight className="w-4" aria-hidden="true" />
                </button>
              </Reveal>
            ))}
          </ul>
        </Container>
      </section>

      <section
        ref={roadmapRef}
        className="section-space bg-paper"
        aria-labelledby="roadmap-title"
      >
        <Container>
          <div className="grid grid-cols-1 items-start gap-6 tablet:grid-cols-[3fr_8fr] tablet:gap-12">
            <Text
              variant="overline"
              className="uppercase text-trust"
            >
              Как это работает
            </Text>
            <RevealHeading level={2} variant="display" id="roadmap-title">
              От сообщения
              <br />
              до Душанбе
            </RevealHeading>
          </div>
          <div className="relative mt-16 max-tablet:pl-16 tablet:mt-24">
            <div className="absolute inset-x-0 top-[1.4rem] hidden h-0.5 bg-rule xl:block" aria-hidden="true">
              <motion.span
                className="block size-full origin-left bg-trust"
                style={reduceMotion ? { scaleX: 1 } : { scaleX: lineScale }}
              />
            </div>
            <ol role="list" className="grid list-none tablet:grid-cols-[repeat(3,1fr)] tablet:gap-x-6 tablet:gap-y-16 desktop:grid-cols-3 desktop:gap-8 xl:grid-cols-6">
              {roadmap.map((step) => (
                <li key={step.number} className="relative block pb-14 tablet:pt-20 tablet:pb-0">
                  <Text as="span" variant="overline" className="absolute -top-3 -left-16 grid size-12 place-items-center rounded-full border-2 border-trust bg-paper text-trust tablet:top-0 tablet:left-0" aria-hidden="true">
                    {step.number}
                  </Text>
                  <RevealHeading level={3} className="mb-[0.8rem]">{step.title}</RevealHeading>
                  <Text variant="body" className="text-muted">{step.description}</Text>
                </li>
              ))}
            </ol>
          </div>
          <Text variant="caption" className="mt-16 border-t border-rule pt-5 text-muted">
            Окончательный план, объём и сроки лечения определяет врач после
            очной диагностики.
          </Text>
        </Container>
      </section>

      <section className="section-space bg-ink text-paper" aria-labelledby="visit-title">
        <Container className="grid grid-cols-1 gap-[clamp(3rem,7vw,8rem)] desktop:grid-cols-[5fr_7fr]">
          <div>
            <Text variant="overline" className="uppercase">
              Визит без неопределённости
            </Text>
            <RevealHeading level={2} id="visit-title" className="mt-4">
              До. Во время. После.
            </RevealHeading>
          </div>
          <ol role="list" className="grid list-none grid-cols-1 gap-6 tablet:grid-cols-[repeat(3,1fr)] tablet:gap-8">
            <Reveal as="li" className="border-t-2 border-accent-2 pt-4">
              <Text as="span" variant="overline" className="uppercase text-accent-2">До визита</Text>
              <Text variant="body" className="mt-4 text-paper/72">
                Собираем доступные снимки и уточняем медицинскую задачу.
              </Text>
            </Reveal>
            <Reveal as="li" className="border-t-2 border-accent-2 pt-4" delay={0.07}>
              <Text as="span" variant="overline" className="uppercase text-accent-2">В Душанбе</Text>
              <Text variant="body" className="mt-4 text-paper/72">
                Проводим очную диагностику и согласуем дальнейшие действия.
              </Text>
            </Reveal>
            <Reveal as="li" className="border-t-2 border-accent-2 pt-4" delay={0.14}>
              <Text as="span" variant="overline" className="uppercase text-accent-2">После визита</Text>
              <Text variant="body" className="mt-4 text-paper/72">
                Остаёмся на связи для дистанционной консультации, контроля
                состояния и передачи рекомендаций.
              </Text>
            </Reveal>
          </ol>
        </Container>
      </section>

      <section className="section-space bg-paper-2" aria-labelledby="duration-title">
        <Container>
          <div className="grid grid-cols-1 items-start gap-[clamp(var(--space-lg),4vw,var(--space-2xl))] tablet:grid-cols-[1fr_2fr] desktop:grid-cols-[3fr_5fr_4fr]">
            <Text
              variant="overline"
              className="uppercase text-trust"
            >
              Планирование поездки
            </Text>
            <RevealHeading level={2} id="duration-title" className="text-balance">
              Сколько дней нужно находиться в Душанбе
            </RevealHeading>
            <Text variant="body" className="text-muted tablet:max-desktop:col-start-2">
              Продолжительность зависит от диагноза, объёма работ и выбранного
              метода. Точный график составляется после изучения вашей ситуации.
            </Text>
          </div>
          <dl className="mt-10 border-t border-rule-2 tablet:mt-16">
            {treatmentDurations.map(([name, duration]) => (
              <div key={name} className="flex flex-col items-start justify-between gap-[0.4rem] border-b border-rule-2 py-5 tablet:flex-row tablet:items-center tablet:gap-8">
                <dt>{name}</dt>
                <dd className="font-bold text-trust">{duration}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      <section className="section-space bg-ink text-paper" aria-labelledby="support-title">
        <Container className="grid grid-cols-1 gap-[clamp(3rem,8vw,8rem)] desktop:grid-cols-[5fr_7fr]">
          <div>
            <Text variant="overline" className="uppercase">
              Организация тура
            </Text>
            <RevealHeading level={2} id="support-title" className="mt-4 text-balance">
              Что может организовать Family Dent
            </RevealHeading>
            <Text variant="body" className="text-paper/65">
              Условия включения дополнительных услуг согласовываются
              индивидуально.
            </Text>
          </div>
          <ul role="list" className="grid list-none grid-cols-1 border-t border-paper/16 tablet:grid-cols-[1fr_1fr]">
            {tourServices.map((item) => (
              <li key={item} className="border-b border-paper/16 p-4">{item}</li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="section-space bg-paper-2" aria-labelledby="language-title">
        <Container className="grid grid-cols-1 gap-[clamp(3rem,8vw,8rem)] desktop:grid-cols-[7fr_5fr]">
          <div>
            <Text
              variant="overline"
              className="uppercase text-trust"
            >
              Языковая поддержка
            </Text>
            <RevealHeading level={2} id="language-title" className="my-4 text-balance">
              Мы говорим на вашем языке
            </RevealHeading>
            <Text variant="body" className="text-muted">
              Для нас важно, чтобы пациент понимал каждый этап лечения.
            </Text>
          </div>
          <ul role="list" className="grid list-none grid-cols-[1fr_1fr] gap-4">
            <li className="type-heading-6 border-t-2 border-accent p-5">Русский</li>
            <li className="type-heading-6 border-t-2 border-accent p-5">Таджикский</li>
            <li className="type-heading-6 border-t-2 border-accent p-5">Английский</li>
            <li className="type-heading-6 border-t-2 border-accent p-5">Узбекский</li>
          </ul>
        </Container>
      </section>

      <section className="section-space bg-surface" aria-labelledby="tourism-faq-title">
        <Container>
          <Text
            variant="overline"
            className="uppercase text-trust"
          >
            Ответы перед поездкой
          </Text>
          <RevealHeading level={2} id="tourism-faq-title" className="mt-4 mb-12 text-balance">
            Часто задаваемые вопросы
          </RevealHeading>
          <div>
            {tourismFaq.map(([question, answer]) => (
              <details key={question} className="group border-t border-rule last:border-b">
                <summary className="tourism-faq-summary type-label flex min-h-18 cursor-pointer list-none items-center justify-between gap-8 tablet:min-h-20">
                  {question}
                  <Text as="span" variant="label" className="text-trust group-open:rotate-45" aria-hidden="true">+</Text>
                </summary>
                <Text variant="body" className="max-w-3xl pb-6 text-muted">{answer}</Text>
              </details>
            ))}
          </div>
        </Container>
      </section>

      <section
        className="relative grid min-h-0 grid-cols-1 overflow-hidden bg-ink tablet:h-[clamp(24rem,56svh,34rem)] tablet:grid-cols-[1fr_1fr]"
        aria-label="FamilyDent и Таджикистан"
      >
        <div className="tourism-manifesto__panel relative overflow-hidden max-tablet:h-[clamp(18rem,40svh,24rem)]">
          <MediaImage
            className="size-full object-cover contrast-105 saturate-80"
            src="/images/family-dent-2-reception.jpg"
            width="4000"
            height="6000"
            loading="lazy"
            alt="Зона ожидания Family Dent 2 в Душанбе"
          />
          <Text as="strong" variant="heading-2" className="absolute bottom-8 left-8 z-1 uppercase text-paper">FamilyDent</Text>
        </div>
        <div className="tourism-manifesto__panel relative overflow-hidden max-tablet:h-[clamp(18rem,40svh,24rem)]">
          <MediaImage
            className="size-full object-cover contrast-105 saturate-80"
            src="/images/tourism/fann-mountains.png"
            width="1024"
            height="1280"
            loading="lazy"
            alt="Горы Таджикистана"
          />
          <Text as="strong" variant="heading-2" className="absolute bottom-8 left-8 z-1 uppercase text-paper">Tajikistan</Text>
        </div>
        <div className="type-heading-3 absolute top-1/2 left-1/2 z-2 w-max -translate-x-1/2 -translate-y-1/2 bg-paper p-4 text-ink tablet:px-7 tablet:py-5">
          Точность
          <br />в лечении.
          <br />
          <em className="text-trust not-italic">Свобода</em> в пути.
        </div>
      </section>

      <section className="bg-paper-2 pt-(--section-y) max-tablet:pb-(--section-y)" aria-labelledby="places-title">
        <Container className="grid grid-cols-1 items-start gap-6 tablet:grid-cols-[3fr_8fr] tablet:gap-12 pb-(--section-heading-gap)">
          <Text
            variant="overline"
            className="uppercase text-trust"
          >
            Между визитами
          </Text>
          <RevealHeading level={2} id="places-title">
            10 мест, ради которых стоит увидеть Таджикистан
          </RevealHeading>
        </Container>
        <ul role="list" className="grid list-none auto-rows-[minmax(12rem,auto)] grid-flow-dense grid-cols-[1fr_1fr] gap-0.5 overflow-hidden bg-ink tablet:auto-rows-[minmax(clamp(16rem,42vw,24rem),auto)] tablet:grid-cols-2 desktop:auto-rows-[minmax(clamp(15rem,24vw,28rem),auto)] desktop:grid-cols-4">
          {places.map((place, index) => (
            <Reveal
              as="li"
              key={place.name}
              className={`tourism-place group relative flex min-w-0 items-end overflow-hidden bg-ink max-tablet:nth-[3n]:col-span-2 ${place.className}`}
              delay={Math.min(index * 0.04, 0.2)}
            >
              <MediaImage
                className="absolute inset-0 size-full object-cover"
                src={place.image}
                width="1200"
                height="900"
                loading="lazy"
                alt={`${place.name} — ${place.meta}`}
              />
              <div className="relative w-full wrap-anywhere px-4 pt-16 pb-4 text-paper tablet:px-[clamp(var(--space-md),2vw,2rem)] tablet:pt-24 tablet:pb-[clamp(1.25rem,2vw,2rem)]">
                <Text as="span" variant="overline" className="uppercase text-paper/70">{place.meta}</Text>
                <Heading level={3} className="mt-[0.4rem] text-balance">{place.name}</Heading>
              </div>
            </Reveal>
          ))}
        </ul>
      </section>

      <figure className="tourism-cinematic relative h-[clamp(20rem,50svh,28rem)] overflow-hidden bg-ink tablet:h-[clamp(22rem,56svh,34rem)]">
        <MediaImage
          className="size-full object-cover contrast-108 saturate-78"
          src="/images/tourism/pamir-road.png"
          width="1536"
          height="1024"
          loading="lazy"
          alt="Дорога через горы Памира"
        />
        <figcaption className="type-display absolute right-(--page-gutter) bottom-10 left-[max(var(--page-gutter),calc((100vw-var(--container-max))/2))] z-1 text-paper max-tablet:pr-4">
          Сменить привычный горизонт
        </figcaption>
      </figure>

      <section
        className="section-space bg-ink text-paper"
        aria-labelledby="consultation-title"
      >
        <Container className="grid grid-cols-1 items-start gap-[clamp(3rem,8vw,var(--space-4xl))] desktop:grid-cols-[minmax(0,5fr)_minmax(28rem,4fr)]">
          <Reveal>
            <Text variant="overline" className="uppercase">
              Следующий шаг
            </Text>
            <Heading level={2} id="consultation-title" className="mt-5 mb-7 max-w-3xl">
              Начните с разговора, а не с билета.
            </Heading>
            <Text variant="body">
              Расскажите о задаче. Координатор поможет подготовить материалы для
              врача и обсудить дальнейший маршрут.
            </Text>
            <Text variant="overline" className="mt-8 max-w-152 uppercase text-paper/68">
              WhatsApp · Telegram · Телефон
              <br />
              <a className="text-accent-2 no-underline" href="tel:+992988770009">+992 98 877 0009</a>
            </Text>
          </Reveal>
          <Reveal className="rounded-lg bg-paper-2 p-5 text-ink shadow-(--shadow-card) max-desktop:max-w-176 tablet:p-[clamp(var(--space-lg),3vw,3rem)]" delay={0.08}>
            <ConsultationForm idPrefix="section" services={services} servicesLoading={servicesLoading} />
          </Reveal>
        </Container>
      </section>

      <ConsultationDialog
        servicesLoading={servicesLoading}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        services={services}
      />
    </div>
  );
}
