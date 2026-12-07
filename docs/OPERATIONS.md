# Безопасность и эксплуатация

Публикация, HTTPS, доверенный proxy, наблюдаемость и откат описаны в
[production runbook](../backend/docs/PRODUCTION.md). Контракты сессий, CSRF,
ролей и административных запросов сохраняются в [API](../backend/docs/API.md).
Не ослаблять Origin/CORS/CSP, cookie, лимиты запросов и защиту входных данных
ради устранения ошибок окружения. `TRUST_PROXY` ограничивается реальным прокси.

Секреты передаются через защищённое окружение, не через Git, браузер, аргументы
команд или логи. Не печатать URI с credentials, cookie, Authorization, пароли,
ключи и тела с персональными данными; использовать request ID и безопасный код
ошибки. Шаблоны `.env.example` содержат только имена и безопасные примеры.

## MongoDB и резервирование

[Схема](../backend/docs/MONGODB_SCHEMA.md) и
[подготовка/миграция](../backend/docs/MONGODB_MIGRATION.md) — основные документы
по базе сайта. Клиническая база не является целью записи. Любые изменения БД,
seed, миграции, создание admin и восстановление требуют отдельного согласования
с указанием цели. Smoke API может записывать служебные счётчики лимитов.

Перед согласованными изменениями обеспечить защищённый backup сайта и проверить
восстановление в изолированную базу; проверка checksum не заменяет restore drill.
Использовать Atlas backups или MongoDB Database Tools с отдельными правами.
Имеющийся `backend/scripts/backup-website.ts` создаёт зашифрованный snapshot,
но не является универсальной процедурой восстановления. По умолчанию он пишет в
`~/FamilyDent-Backups/database/`; при согласованном запуске можно задать внешний
абсолютный `--output`; ключ хранить отдельно от шифротекста с ограниченным доступом.
Не публиковать dump, данные пациентов или ключи в отчётах.

Правила хранения архивов описаны в [AGENTS.md](../AGENTS.md). Сохраняйте версии,
контрольные суммы и сведения о проверке восстановления.

Откат приложения использует предыдущий image и согласованный fallback release.
Не восстанавливать старую БД поверх новых заявок; перенос новых данных требует
отдельного плана. Статус проверок: [VERIFICATION](../backend/docs/VERIFICATION.md),
оставшиеся работы: [roadmap](ROADMAP.md).

## GitHub Actions

CI uses Node 24, npm 11.19.1, `npm ci` and actions pinned by commit SHA.
Frontend, backend, dependency audit and container jobs run on every supported
event. Frontend includes browser and SEO tests against isolated servers.
Backend installs only the backend and contracts workspaces and tests against
an ephemeral MongoDB replica set. The container job scans the API and combined
images with Trivy. The final `verify` check requires all four jobs to succeed,
including after a job is cancelled or skipped. Superseded pull request runs
can be cancelled. Production publishes through the configured hosting services.

Use `actionlint -shellcheck= .github/workflows/ci.yml` to validate workflow
syntax locally. Hosted GitHub execution and branch rules require separate
verification in GitHub.

## Политика конфиденциальности

Страница `/privacy` содержит описание полей действующих форм и помечена как
редакция на согласовании. Владелец подтверждает данные оператора, правовые
основания, сроки хранения, получателей и страны передачи данных, порядок
обращений и контакты по вопросам конфиденциальности перед публикацией
окончательной редакции.
