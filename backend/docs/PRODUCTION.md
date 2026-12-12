# Запуск на проде

Runbook описывает согласуемые действия, а не уже завершённую публикацию.
VPS fallback deployment ожидается. Перед публикацией закрыть замечания npm audit.
Изменения БД и инфраструктуры требуют отдельного явного разрешения.
Медиа-контракт FML-006: [MEDIA](../../docs/MEDIA.md), пошаговая инструкция:
[FML-005](../../docs/FML-005-FALLBACK-DEPLOYMENT.md). Перед выпуском Caddy должен
обслуживать `/fallback/` из RO mount
`/srv/familydent/media-fallback:/media-fallback:ro`; это отдельный внешний
комплект, не содержимое образа. Факт настройки проверить на VPS.


## Подготовка

Нужны домен с DNS на сервер, открытые 80/443, Docker Engine + Compose v2 и MongoDB
Atlas / replica set. Standalone MongoDB не поддерживает нужные транзакции.
Atlas ограничьте IP сервера. Приложению выдайте readWrite только на familydent_web,
без прав на клиническую БД. Миграционные credentials хранятся отдельно и не
передаются работающему контейнеру.

```bash
npm ci
cp backend/.env.example backend/.env
cp backend/deploy/.env.example backend/deploy/.env
chmod 600 backend/.env backend/deploy/.env
```

Настроенные файлы не заменяйте шаблоном. Укажите:

- backend/deploy/.env: реальный SITE_DOMAIN и версию IMAGE_TAG.
- backend/.env: MongoDB URI, MONGODB_DATABASE, случайный SESSION_SECRET,
  APP_ORIGINS=https://ваш-домен, NODE_ENV=production.
- Бот остаётся отключён до готовности HTTP-приёмника и секретов.

Переменные перечислены в [шаблоне](../.env.example). Генерация секрета:
`openssl rand -hex 48`; используйте отдельный результат для каждого назначения.
Process env имеет приоритет. VITE_API_URL оставьте пустым для одного origin.

Подготовьте backend/.env.migration.local и выполните npm run db:setup.
Для новой БД — npm run content:seed; для переноса website-источника — db:migrate
однократно. Затем npm run db:verify. Уже инициализированной базе нужен только
db:setup без повторного seed/переноса старого снимка. Клиническая БД не меняется.

Администратор создаётся `npm run admin:create` с ADMIN_EMAIL, ADMIN_NAME и
ADMIN_PASSWORD через защищённое окружение. Пароль можно ввести без эха в bash:

```bash
read -r -s -p 'Admin password: ' ADMIN_PASSWORD
export ADMIN_PASSWORD
npm run admin:create
unset ADMIN_PASSWORD
```

Email и имя задайте отдельно. Пароль не попадает в аргументы или историю команд.
Постоянные ADMIN-переменные не нужны runtime-контейнеру.

## Docker и HTTPS

```bash
docker compose --env-file backend/deploy/.env -f backend/deploy/compose.yml config --quiet
docker compose --env-file backend/deploy/.env -f backend/deploy/compose.yml up -d --build
docker compose --env-file backend/deploy/.env -f backend/deploy/compose.yml ps
```

Контекст сборки — корень. .dockerignore исключает env-файлы, Git, ключи, бэкапы
и node_modules. Multi-stage image собирает сайт и API, оставляет production-
зависимости и запускает скомпилированный Node под пользователем node. API имеет
read-only filesystem, ограничения ресурсов и отключённые дополнительные capabilities.
MongoDB и API-порт наружу не публикуются; доступен Caddy на 80/443. Caddy получает
и обновляет TLS-сертификат автоматически.

TRUST_PROXY доверяет только Caddy 172.30.0.2/32. При конфликте сети согласованно
измените subnet, адреса и TRUST_PROXY. Дополнительный CDN требует настройки trusted
proxies в Caddy; не ставьте TRUST_PROXY=true или число hop. Не добавляйте
недоверенные контейнеры в сеть прокси.

```bash
SMOKE_BASE_URL=https://ваш-домен npm run db:smoke
```

/api/health/live проверяет процесс; /api/health/ready — MongoDB. При старте
проверяются также схема и инициализация контента. SIGTERM останавливает HTTP
и воркер с ожиданием текущей задачи; после аварии аренда задачи истекает и доставка
восстанавливается.

Без Docker: настроить такую же раздачу `/fallback/` внешним HTTPS-прокси;
backend сам fallback-папку не раздаёт. Затем `npm run build` и
`NODE_ENV=production SERVE_FRONTEND=true npm start` за HTTPS-прокси.
Use Node 24 (or Node 22.18+ from the Node 22 line) and workspace production
dependencies. `FRONTEND_DIST=../dist` is relative to `backend/`. Production
session cookies require HTTPS.

## Интеграции и наблюдаемость

Согласуйте [HTTP-контракт](BOT_CONTRACT.md), внесите адрес и отдельные секреты,
включите BOT_ENABLED=true и пересоздайте контейнер. Накопленные заявки отправятся
автоматически: предварительно проверьте очередь и готовность оператора.
Telegram webhook существующего бота не меняется.

JSON-логи содержат request ID, путь, статус, время и безопасный код ошибки.
Не включайте запись тел, cookie и Authorization в стороннем прокси. Следите за
readiness, 5xx/429, числом и возрастом pending/dead-задач, местом в MongoDB
и сроками сертификатов.

Отдельный воркер: та же сборка, `node backend/dist/worker.js`; у API
WORKER_ENABLED=false. Экземпляры используют общую MongoDB-очередь. Дедупликация
на стороне бота обязательна и с одним воркером.

## Обновление, бэкапы и откат

1. Снимите защищённый бэкап `familydent_web` и проверьте восстановление в отдельную
   `familydent_web_restore_*` базу. Используйте Atlas backups при доступном тарифе
   или MongoDB Database Tools с отдельными правами резервирования. Экспорты не
   кладите в Git, public/ или образ.
2. Выполните npm ci, lint, test, test:integration, build и
   `npm audit --omit=dev --audit-level=high`.
3. Примените схему migration-пользователем и выполните db:verify. Текущая схема
   добавляет поля и коллекции без удаления контента.
4. Сохраните образ с новым IMAGE_TAG, пересоздайте сервисы, проверьте readiness
   и smoke. После подключения реального бота проверьте весь путь реальной заявки.
5. Откат: предыдущий сохранённый IMAGE_TAG и Compose up -d --no-build. Данные
   и очередь не удаляются. Не восстанавливайте старый снимок поверх новых заявок
   без плана переноса изменений.

### Заявки при обновлении, ротации и откате

Для активной попытки все экземпляры, принимающие POST, должны использовать
один и тот же ключ HMAC. Если `APPLICATION_IDEMPOTENCY_SECRET` отсутствует,
API использует `SESSION_SECRET`. Обе переменные хранятся только в runtime-секретах API.
Изменение эффективного ключа HMAC делает сохранённые попытки недоступными для поиска.

1. До ротации зафиксируйте действующее значение `SESSION_SECRET` в
   `APPLICATION_IDEMPOTENCY_SECRET` через хранилище секретов. Если отдельный
   ключ уже используется, сохраните его. Проверьте версии секретов на всех
   экземплярах без вывода значений. Обновите API до совместимой версии на всех
   узлах и только затем выпускайте сайт с ключами `fd1_` и `fd0_`.
2. Меняйте `SESSION_SECRET` отдельно после обновления API. Это меняет CSRF и
   ключи лимитов. Отзыв cookie-сессий выполняется отдельно. При плановой
   замене самого HMAC-ключа остановите приём новых заявок, дождитесь окончания
   активных окон (24 ч плюс 5 мин допуска и запас на рассинхронизацию),
   переключите все экземпляры согласованно и только затем возобновите приём.
3. Для отката сайта оставьте совместимый API на обоих маршрутах заявок.
   При откате остальных модулей API направляйте эти POST на версию, проверяющую
   сроки `fd1_` и `fd0_` и использующую закреплённый ключ. Старый образ, читающий только
   `SESSION_SECRET`, допустим для прежних UUID лишь с тем же эффективным
   секретом. При смене значения или наличии клиентов с `fd1_` или `fd0_` сохраните
   совместимый обработчик. Старый API может принять даже давно истёкший ключ
   после удаления маркера. Возвращать скомпрометированный секрет нельзя.

Синхронизируйте часы API и MongoDB. Допустимое расхождение для эксплуатации
составляет не более пяти минут. Для `fd1_` и `fd0_` логическое окно составляет 24 часа,
а поле `expiresAt` задаёт физическое удаление на один час позже. Этот запас
защищает от раннего удаления записи TTL-монитором при отставании часов API.
Для UUID срок хранения остаётся прежним.

Подготовка не создаёт DNS, TLS-сертификат, сервер и реальный HTTP-приёмник бота.
Для фактической публикации нужны указанные параметры инфраструктуры.

Постоянные backups и архивы хранить вне репозитория и `/tmp`:
[политика хранения и восстановления](../../docs/OPERATIONS.md).

## Netlify + Northflank

From the repository root, build the independently deployable API image:

```bash
docker build --file backend/Dockerfile --target api --tag familydent-api:local .
```

The `api` image runs as a non-root user and installs production dependencies
from the backend and contracts workspaces. It expects runtime environment
settings and serves the API. On an approved Northflank build configuration,
use the repository root build context, `backend/Dockerfile`, and the `api`
target. The default `combined` target remains the Caddy/VPS option. Keep the
existing API origin and compatible HTTP contract when switching images.

Frontend на Netlify получает `VITE_API_URL` (HTTPS origin Northflank без `/api`)
и публичные media origins только на этапе сборки. При `NETLIFY=true` этот origin
используется для proxy rewrite в `dist/_redirects`; браузер обращается к `/api`
на origin Netlify. Правила `/api/*` и `/api` с `200!` предшествуют маршрутам SPA. Публичные формы отправляются без сессии.
MongoDB URI, SESSION_SECRET,
секреты бота задаются исключительно runtime-секретами Northflank; их нельзя
передавать в VITE-переменные или Docker build args. `_headers` генерируется Vite
из публичных API/CDN origins и применяется Netlify; Helmet на API не защищает HTML
на другом хосте. После смены API/CDN origins пересобрать frontend и проверить CSP.

`APP_ORIGINS` содержит точный frontend origin, без wildcard и автоматического
доверия всем preview deployments. По умолчанию операторские session cookies `SameSite=Lax`.
Same-origin proxy позволяет оставить `SESSION_SAME_SITE=lax`: host-only cookie
без Domain получает браузер от Netlify, с `__Host-`, Secure и HttpOnly.
Переход на VPS сохраняет `/api`: `NETLIFY=false`, пустой `VITE_API_URL`, Caddy
перед API. При временной прямой cross-site
схеме доступен явный `SESSION_SAME_SITE=none` только с production HTTPS: остаются
`__Host-`, Secure, HttpOnly, точный Origin и session-bound CSRF. Ограничения браузера
на сторонние cookies всё равно действуют; эта настройка не гарантирует работу
входа во всех браузерах и не должна включаться для обычного same-site deployment.
Изменение реальных runtime settings и доменов — отдельная операция.

После согласованной публикации проверить Request URL на origin Netlify,
`Set-Cookie` без Domain, `/me` для сотрудников, CSRF, logout и отсутствие
кеширования auth/ошибок. Netlify proxy имеет timeout 26 секунд: потерянный ответ
заявки повторять с теми же данными и ключом идемпотентности; timeout не доказывает
отсутствие записи. Клиент хранит ключи неопределённых отправок только в памяти
вкладки, без персональных данных в storage. Не обновлять вкладку до выяснения
результата. Реальная работа rewrite и cookie требует проверки после deployment;
локальный proxy не подтверждает настройки платформы.

Northflank завершает TLS на ingress. `TRUST_PROXY` задавать только для проверенных
адресов/CIDR непосредственных доверенных прокси, не `true`, hop count или `/0`.
`X-Forwarded-For` может содержать клиентские значения, поэтому нельзя доверять всей
цепочке. `X-Envoy-External-Address` заменяется Northflank на public ingress, но не
считается доверенным для прямого internal/VPC-доступа. Фактические ingress ranges,
доступность прямых service ports и правильное разделение лимитов между клиентами
проверить в своей конфигурации платформы. Не угадывать IP-диапазоны.
При Netlify proxy ближайший внешний адрес для Northflank может принадлежать
Netlify: нельзя автоматически считать его адресом посетителя. Проверить цепочку
на двух контролируемых клиентах и попытку подделки X-Forwarded-For. В TRUST_PROXY
допускать только проверенные прокси всех нужных переходов; произвольные значения
слева от первого недоверенного адреса Express игнорирует. Без подтверждённой
цепочки лимиты могут объединять посетителей; это ограничение нужно устранить
в настройках ingress до приёмки. Не доверять клиентскому заголовку только по имени.

Liveness: `/api/health/live`; readiness: `/api/health/ready`. Readiness объединяет
одновременные MongoDB ping, кеширует ответ на 1 секунду и ограничивает ping 1,5 с.
Northflank probes должны учитывать время старта и graceful shutdown до 30 с.
При отдельном worker у API `WORKER_ENABLED=false`; signing/session secrets должны
быть согласованы между репликами. Не запускать дополнительные workers для аудита.

В Atlas подтвердить отдельный runtime-user с правами только на `familydent_web`,
без прав на клиническую БД; migration credentials хранить отдельно. Встроенный
`readWrite` включает часть DDL: для строгого запрета изменения схемы требуется
custom runtime role с нужными CRUD-действиями, а не только `autoIndex=false`. Проверить
IP access list, TLS, backups и восстановление в изолированную restore-базу.
API и воркер в production используют TLS и проверку сертификатов для обоих
форматов URI MongoDB. При частном CA передайте его через настройку драйвера.
Код выбирает только `familydent_web`/`familydent_web_*` и не создаёт индексы автоматически,
но не может доказать фактические роли и network rules в Atlas без доступа к ним.

Относительный `/fallback/` на Netlify сам по себе не обращается к VPS: ранее
подготовленный Caddy/volume необходимо отдельно разместить и маршрутизировать.
До этого отказ R2 завершается нейтральным состоянием; тяжёлые оригиналы в Git не возвращать.
Для отката сохранить предыдущие Netlify deploy и Northflank image/revision;
БД ради отката headers или зависимостей не восстанавливать.

Источники: [Northflank ingress и headers](https://northflank.com/docs/v1/application/network/networking-on-northflank),
[Express behind proxies](https://expressjs.com/guide/behind-proxies/),
[MDN third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies).

Источники proxy: [Netlify rewrites](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/).
