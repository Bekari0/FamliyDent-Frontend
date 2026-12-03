# Архитектура Family Dent

React 19, React Router и Vite обслуживают публичный сайт и интерфейсы аккаунта.
API — отдельный npm workspace `backend`, Express 5, TypeScript, Mongoose.
Локальные команды и порты: [README](../README.md); серверные модули и команды:
[backend README](../backend/README.md).

Браузер обращается к `/api` на одном origin: локально через Vite proxy,
при same-origin deployment через Caddy к backend. Текущее публичное размещение:
Netlify frontend и Northflank API, соединённые HTTPS/CORS; MongoDB доступна только
backend. Backend также может обслуживать собранный frontend за Caddy.
Runtime backend запускается из `backend/dist`, frontend собирается в `dist`.
MongoDB требует Atlas или replica set для транзакций заявки и outbox.
База сайта `familydent_web` отделена от клинической `FamilyDent`.
Старые website-коллекции служат только источником однократной миграции.

Контент и ссылки на медиа читаются через API; исходные bootstrap-данные находятся
в `backend/scripts/seeds`, а не являются текущей рабочей БД. Runtime проверяет
схему, но DDL и индексы применяются отдельно migration-пользователем.
Заявка и задача доставки создаются атомарно; бот дедуплицирует `eventId`, так как
доставка имеет семантику at least once. Бот и AI требуют отдельных настроек;
их фактическую доступность нельзя вывести из наличия кода адаптера.

Сохраняемые контракты: [API](../backend/docs/API.md),
[бот](../backend/docs/BOT_CONTRACT.md), [MongoDB](../backend/docs/MONGODB_SCHEMA.md).
Медиа: [R2/fallback](MEDIA.md). Production и откат:
[runbook](../backend/docs/PRODUCTION.md). Не считать наличие конфигурации
подтверждением успешного развёртывания.
