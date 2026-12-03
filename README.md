# Family Dent

Сайт на React/Vite и отдельный Node.js backend на Express 5, TypeScript и Mongoose.
Весь серверный код, MongoDB, миграции, интеграции и конфигурация прода находятся в
[`backend/`](backend/README.md). Клиническая система `FamilyDent` остаётся отдельной;
сайт использует самостоятельную базу `familydent_web`.

Публичное размещение: frontend Netlify, API Northflank, MongoDB Atlas и R2.
Настройки сессий, proxy, резервного копирования и внешнего fallback описаны в
[production runbook](backend/docs/PRODUCTION.md); их фактическое состояние
проверяется отдельно в панели платформы.

## Запуск

Node.js 22.12+ или 24 LTS, npm и MongoDB replica set / Atlas.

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

Проект использует npm и единый `package-lock.json`; Bun lockfiles не нужны.
`netlify.toml` задаёт Node 24, npm 11.19.1, команду `npm run build` и publish
каталог `dist`. Настройки файла заменяют build command из интерфейса Netlify.
Не запускайте сборку через `bun run build`: npm workspace flags не являются
синтаксисом Bun. Netlify публикует frontend; API разворачивается отдельно.
В Netlify задайте `VITE_API_URL=https://your-api.code.run` (без `/api`) и
`VITE_MEDIA_BASE_URL` — HTTPS origin R2/CDN. При `NETLIFY=true` Vite генерирует
`dist/_redirects`: `/api/*` проксируется на этот backend до SPA rewrite. Браузер
использует собственный `/api`, поэтому cookie остаётся first-party и не зависит
от разрешения third-party cookies. Hostname API без схемы нормализуется
в HTTPS; недопустимые адреса останавливают сборку. В `APP_ORIGINS` backend должен
быть точный origin frontend; CORS credentials и проверки Origin сохраняются.
Vite генерирует HTML с отдельными метаданными для основных страниц, правила для
вложенных маршрутов и `404.html`. На временном адресе HTML и заголовки Netlify
содержат `noindex`. Сканирование страниц разрешено, чтобы поисковик увидел этот
параметр.

После подключения официального домена задайте `VITE_SITE_URL` (HTTPS origin)
и `VITE_SEO_INDEX=true` в production-контексте. Netlify previews сохраняют
`noindex`. Проверьте перенаправление временного адреса, canonical, robots.txt и
sitemap.xml перед отправкой карты сайта в поисковые системы.

В карту по умолчанию входят постоянные канонические разделы. Для статических
метаданных и записи в sitemap у услуг и статей укажите
`SEO_PUBLISHED_PAGES_FILE`, путь вне репозитория к массиву объектов
`{path,title,description}` из проверенного публичного каталога. Допустимы
`/services/<slug>` и `/blog/<slug>`. Обновляйте список вместе с публикацией
контента. SPA загружает актуальные услуги и статьи из API в обоих режимах.
Неизвестный статический маршрут возвращает 404. Несуществующий slug под
`/services/` или `/blog/` показывает страницу ошибки с `noindex` после
ответа API. Полный HTML контента пока зависит от выполнения JavaScript.
В robots.txt доступен `/api/content/`, чтобы поисковый робот мог загрузить данные
при рендеринге. Сам JSON API отдаёт `X-Robots-Tag: noindex`.

`npm run typecheck` проверяет frontend и backend напрямую через их tsconfig.
`npm run lint` вызывает эту проверку; `npm run build` затем собирает Vite и backend.
Вызовов одноимённого корневого скрипта через workspace в этой цепочке нет.

## Проверки

```bash
npm run lint
npm test
npm run test:integration
npm run build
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
временный MongoDB replica set и API за локальным proxy; worker, bot и AI отключены.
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

Бот и нейросеть отключены до внесения параметров реальных сервисов. Заявки при этом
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
