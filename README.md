# Family Dent

Сайт на React/Vite и отдельный Node.js backend на Express 5, TypeScript и Mongoose.
Корневой пакет собирает frontend. Публичные DTO, валидаторы форм и правила
медиа находятся в `packages/contracts/`. Серверные модули, MongoDB, миграции,
интеграции и конфигурация API находятся в
[`backend/`](backend/README.md). Клиническая система `FamilyDent` остаётся отдельной;
сайт использует самостоятельную базу `familydent_web`.

Публичное размещение: frontend Netlify, API Northflank, MongoDB Atlas и R2.
Настройки сессий, proxy, резервного копирования и внешнего fallback описаны в
[production runbook](backend/docs/PRODUCTION.md); их фактическое состояние
проверяется отдельно в панели платформы.

## Запуск

Node.js 24 LTS (see `.nvmrc`), npm 11.19.1, and a MongoDB replica set or Atlas.
Node.js 22.18+ from the Node 22 line is also supported.

```bash
npm ci
cp .env.example .env
cp backend/.env.example backend/.env
```

Заполните `backend/.env`: URI пользователя приложения с доступом только к базе
сайта и случайный `SESSION_SECRET`. Не заменяйте уже настроенные локальные файлы.
Для нового окружения после отдельного согласования операций с БД выполните
[подготовку базы](backend/docs/MONGODB_MIGRATION.md).
После инициализации: `npm run dev`.

Фронтенд: `http://localhost:3000`. API: `http://localhost:8787`. Vite проксирует
`/api`; MongoDB URI и ключи интеграций в браузер не передаются. API стартует после
проверки схемы и инициализации контента. Отдельные процессы: `npm run dev:api` и
`npm run dev:web`. `PORT` в backend/.env меняет API-порт; `WEB_PORT` — порт Vite.

## Сборка на Netlify

Netlify uses Node 24 and npm 11.19.1. It installs the locked website dependency
graph with `npm ci`, checks frontend types, builds the site and publishes
`dist/`. The API is deployed separately.
В Netlify задайте `VITE_API_URL=https://your-api.code.run` (без `/api`) и
`VITE_MEDIA_BASE_URL` — HTTPS origin R2/CDN. При `NETLIFY=true` Vite генерирует
`dist/_redirects`. Браузер использует собственный `/api`, поэтому cookie
остаётся first-party. Hostname API без схемы нормализуется в HTTPS.
В `APP_ORIGINS` backend должен быть точный origin frontend.

### Предварительный рендеринг и индексация

Netlify-сборка читает опубликованный контент из `/api/content/:type` по
`VITE_API_URL`. Vite рендерит существующие React-страницы в HTML, включая
профили врачей `/doctors/:slug`, услуги и статьи. Новые и изменённые slug
попадают в следующую сборку, снятые с публикации исключаются. Отсутствующие
страницы на Netlify получают HTTP 404. При ошибке API, некорректных данных или
достижении лимита 500 записей на коллекцию сборка завершается с ошибкой.

После изменения опубликованных данных выполните **Trigger deploy** в Netlify
или вызовите [Netlify Build Hook](https://docs.netlify.com/build/configure-builds/build-hooks/)
из доверенного процесса публикации контента. Вызовите его после истечения
кеша публичного API (до 90 секунд). URL хука храните в секретах процесса
публикации. Git push также запускает новую сборку. Неуспешная сборка сохраняет
последний успешный деплой.

В production-контексте задайте `VITE_SITE_URL` (официальный HTTPS origin) и
`VITE_SEO_INDEX=true` после подключения домена. Только тогда публикуется
`sitemap.xml` с постоянными каноническими разделами и всеми опубликованными
страницами врачей, услуг и статей. Временный адрес и предпросмотры имеют
`noindex` до подключения официального домена. После включения индексации
основной адрес `familydent.netlify.app` перенаправляет на официальный домен,
предпросмотры сохраняют `noindex`.

Для самостоятельной сборки фронтенда или VPS можно задать `SEO_API_URL`
как публичный API origin, доступный на этапе сборки. Он используется только
сборкой. Для VPS повторите сборку образа с этим параметром после правок
контента. Сборка без API для разработки или запуска отдельного backend
оставляет клиентскую загрузку данных и `noindex`. Для индексируемой сборки API
обязателен. `robots.txt` разрешает обход страниц, чтобы робот видел `noindex`.
JSON API продолжает отдавать `X-Robots-Tag: noindex`.

From the repository root, `npm run build:web` and `npm run build:backend` build
each application independently. `npm run typecheck:web` checks website types,
and `npm run typecheck --workspace @familydent/backend` checks backend types.
`npm run build` checks architecture and types before building both apps.
The backend Dockerfile has an independent `api` target. See the
[deployment runbook](backend/docs/PRODUCTION.md).

## Проверки

```bash
npm run lint
npm test
npm run test:integration
npm run build
npm run test:seo
npx playwright install --with-deps chromium firefox webkit
MEDIA_FALLBACK_DIR=/absolute/path/to/familydent-media-fallback npm run test:browser
```

Интеграционные тесты поднимают временный MongoDB replica set; при первом запуске
загружается бинарник MongoDB. Рабочая база сайта не используется.
`npm run db:verify` проверяет настроенную базу; после согласования цели
`npm run db:smoke` проверяет API
и все 18 типов публичного контента без создания тестовых заявок. HTTP-запросы
могут обновлять служебные счётчики лимитов; это не строго read-only проверка БД.

Полный прогон: `npm run check`. Браузерные тесты используют `dist`, публичные
тестовые данные и отдельный порт 4173. Fullstack-сценарии поднимают собственный
временный MongoDB replica set и API за локальным proxy; worker и bot отключены.
Рабочая БД не используется. Для этих тестов собирайте с пустым `VITE_API_URL`
и `NETLIFY=false`. Проверяются Chromium, Firefox, WebKit и мобильный WebKit.
Актуальные границы проверки: [проверки](backend/docs/VERIFICATION.md).

## UI-kit

Токены, адаптивная типографика и общие компоненты: [`src/ui-kit`](src/ui-kit/README.md).
Каталог в режиме разработки: `http://localhost:3000/ui-kit`. Цвета, семейства шрифтов
и размеры текста для мобильного, планшета и десктопа задаются в одном
[`tokens.css`](src/ui-kit/tokens.css).

## Документация

- [Архитектура и границы системы](docs/ARCHITECTURE.md).
- [R2 и внешний fallback](docs/MEDIA.md).
- [Безопасность и эксплуатация](docs/OPERATIONS.md).
- [План оставшихся работ](docs/ROADMAP.md).
- [Правила работы в репозитории](AGENTS.md).

- [Архитектура и команды backend](backend/README.md).
- [API, авторизация и административные операции](backend/docs/API.md).
- [HTTP-контракт существующего Telegram-бота](backend/docs/BOT_CONTRACT.md).
- [Прод, HTTPS, резервное копирование и откат](backend/docs/PRODUCTION.md).
- [Результаты проверки и её границы](backend/docs/VERIFICATION.md).
- [Схема MongoDB](backend/docs/MONGODB_SCHEMA.md) и [миграция](backend/docs/MONGODB_MIGRATION.md).

Бот отключён до настройки HTTP-приёмника. Заявки при этом
сохраняются в MongoDB с задачей доставки; после включения бота очередь обрабатывается
автоматически. Подтверждение записи поступает от существующего бота.

## Заголовки frontend

Vite генерирует `dist/_headers` для Netlify: CSP и защитные HTTP-заголовки
применяются к frontend, независимо от Helmet отдельного API. Политика разрешает
точные проверенные публичные origins из `VITE_API_URL`, media base и legacy media
настроек сборки; при смене этих адресов нужна пересборка. Локальные fallback,
шрифты, inline-стили React/Motion, существующие изображения и iframe сохраняются.
Скрипты разрешены только с собственного origin, без `unsafe-eval`.
`vite preview` применяет те же заголовки для браузерных проверок; Vite dev — нет.
Публикация и проверка заголовков на Netlify требуют отдельного развёртывания;
наличие файла в локальной сборке не подтверждает их применение в production.
