# Family Dent backend

Отдельное npm workspace `@familydent/backend`: Node.js + TypeScript, Express 5,
Mongoose 9. Runtime работает из скомпилированного `dist/` без `tsx`.

```text
backend/
  src/
    config/          проверка env и адресов интеграций
    database/        подключение, схема MongoDB, миграция старого сайта
    models/          строгие Mongoose-модели объявленных коллекций
    middleware/      постоянные лимиты запросов
    modules/
      auth/          аккаунты, сессии, пароли, CSRF
      content/       публичный контент и готовые медиа
      applications/  заявки и транзакционная очередь
      bot/           подписанный HTTP-мост и воркер доставки
      admin/         заявки, очередь, контент, аудит
    lib/             общие функции
    types/           доменные типы
  scripts/           подготовка/проверка БД, создание admin, seed
  tests/             unit и интеграционные тесты
  deploy/            Compose и Caddy
  docs/              API, контракты и эксплуатация
```

Build the API from the repository root with `npm run build:backend`.
The backend consumes browser-safe public contracts from
`@familydent/contracts` and retains its own database schema, models and
runtime environment. The `api` Docker target provides an independent image.

## Данные и защита

MongoDB использует 18 коллекций контента и 12 служебных коллекций. Документы плоские,
со стабильными ID, датами BSON, статусом публикации и индексами. MongoDB-валидаторы
и Mongoose-модели строятся из одного объявления схемы. Runtime не меняет схему
и не создаёт индексы автоматически. DDL выполняется отдельно пользователем миграции;
пользователь приложения ограничен `familydent_web`.

Пароли: salted scrypt; старые website-хеши поддерживаются и обновляются при входе.
Случайный session token хранится в БД как SHA-256. В проде cookie имеет `HttpOnly`,
`Secure`, `SameSite=Lax` и префикс `__Host-`. TTL дополняется проверкой срока сессии.
Изменяющим запросам с сессией нужен CSRF-токен. В проде браузерным POST/PATCH нужен
точный разрешённый `Origin`.

Публичные заявки анонимны. Вход доступен только сотрудникам. `staff` читает заявки
и управляет очередью, `admin` также редактирует контент.
Изменения контента проверяют ревизию и создают аудит без копирования персональных
данных. Черновики и внутренние поля скрыты из публичного API. Для архивации служит
`publicationStatus=archived`.

Есть ограничение размера JSON, строгие входные схемы, постоянные лимиты запросов,
нормализация IPv6, точный CORS, Helmet/CSP, безопасные ошибки и журнал с request ID
без тел запросов и секретов. Ключи лимитов содержат HMAC IP вместо исходного IP.
`TRUST_PROXY` задаётся только адресами доверенного прокси.

Заявка и outbox-событие записываются одной транзакцией. Воркеры захватывают задачу
с арендой и уникальным токеном, повторяют временные ошибки, прекращают доставку
постоянных ошибок и дают оператору повторить `dead`-задачу с аудитом. Семантика
доставки — **at least once**: бот обязан дедуплицировать `eventId`.

## Команды из корня

Команды изменения БД (`db:setup`, `db:migrate`, `content:seed`, `media:set-url`,
`admin:create`) выполняются только после отдельного согласования цели.
`db:smoke` не создаёт заявки, но может обновлять служебные лимиты API.


| Команда                                                                  | Назначение                                                    |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `npm run dev`                                                            | API, ожидание readiness, затем Vite                           |
| `npm run dev:api`                                                        | API с автоматическим перезапуском                             |
| `npm run db:setup`                                                       | Валидаторы и индексы через migration credentials              |
| `npm run db:migrate`                                                     | Однократный перенос website-данных старой БД                  |
| `npm run content:seed`                                                   | Инициализация пустой БД bootstrap-контентом                   |
| `npm run db:verify`                                                      | Схемы, индексы, документы и связи                             |
| `npm run db:smoke`                                                       | Проверка API без записи данных                                |
| `npm run media:set-url -- "/images/a.webp" "https://cdn.example/a.webp"` | Назначение HTTPS URL существующему медиа                      |
| `npm run admin:create`                                                   | Новый admin из `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`  |
| `npm run build`                                                          | Проверки типов, сборка фронтенда и backend                    |
| `npm start`                                                              | Скомпилированный API с настройками backend/.env / process env |
| `npm run worker --workspace @familydent/backend`                         | Отдельный воркер; в API задайте `WORKER_ENABLED=false`        |

Учётные данные администратора передавайте через защищённое окружение или временный
ввод без эха, не через аргументы команды и не в Git. Существующий аккаунт CLI не
перезаписывает. Готового пароля администратора нет.

Подключение бота: [BOT_CONTRACT.md](docs/BOT_CONTRACT.md).
Публикация: [PRODUCTION.md](docs/PRODUCTION.md).

Общие документы: [архитектура](../docs/ARCHITECTURE.md),
[R2 и fallback](../docs/MEDIA.md), [безопасность и backups](../docs/OPERATIONS.md),
[проверки](docs/VERIFICATION.md), [roadmap](../docs/ROADMAP.md).
VPS fallback deployment ожидается; проблемы зависимостей могут оставаться.
