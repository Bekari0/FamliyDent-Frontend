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

Постоянные архивы лежат вне репозитория в `/home/beka/FamilyDent-Backups/`,
не в `/tmp`. Архив материалов до FML-006:
`/home/beka/FamilyDent-Backups/FML-006/previous-work-materials.tar.gz`.
Это архив рабочих материалов, а не утверждение о наличии свежего restore-ready
backup MongoDB. Хранить версии, контрольные суммы и сведения о проверке;
не добавлять media/report/backup binaries в Git или Docker image.

Откат приложения использует предыдущий image и согласованный fallback release.
Не восстанавливать старую БД поверх новых заявок; перенос новых данных требует
отдельного плана. Статус проверок: [VERIFICATION](../backend/docs/VERIFICATION.md),
оставшиеся работы: [roadmap](ROADMAP.md).
## GitHub Actions

Для runs [47004975911](https://github.com/Bekari0/FamliyDent-Frontend/actions/runs/47004975911)
(`b28d922`) и [46998419306](https://github.com/Bekari0/FamliyDent-Frontend/actions/runs/46998419306)
(`a8ecd9e`) GitHub сообщает `Invalid workflow file`, строки 13–14:
`Unrecognized named-value: 'runner'`. Контекст `runner` недоступен в job-level
`env`; оба run завершились до создания jobs (jobs/check-runs пусты).
Временные пути теперь задаются через `RUNNER_TEMP` и `GITHUB_ENV` внутри step.
Runner — `ubuntu-latest`, Node 24, npm закреплён на 11.19.1; `contents: read`
достаточно для checkout. Actions обновлены до релизов с runtime Node 24
и закреплены на проверенных SHA; Node/npm приложения задаются отдельно.
Тесты, оба audit gate и Docker build сохранены.
Контексты можно проверить локально `actionlint -shellcheck= .github/workflows/ci.yml`.

Billing/usage, repository Actions permissions и настройки runners недоступны
текущему GitHub App/API без административного доступа; их состояние не подтверждено.
Подтверждённая причина этих двух сбоев — конфигурация workflow, не billing.
Для этого публичного репозитория стандартные GitHub-hosted runner minutes бесплатны;
это не подтверждает частные billing/usage settings аккаунта.
Если после публикации исправления jobs всё ещё не стартуют, владелец проверяет:

1. Repository → Settings → Actions → General: Actions разрешены, политика допускает
   `actions/checkout`, `setup-node`, `cache`, `upload-artifact` и `docker/*`.
   Для workflow достаточно read-only GITHUB_TOKEN; write-all не требуется.
2. Settings → Actions → Runners: runner `ubuntu-latest` является GitHub-hosted,
   self-hosted runner для этого workflow не нужен. Проверить доступность hosted
   runners и точную аннотацию нового run, а не искать логи несуществующего job.
3. Аккаунт Bekari0 → Settings → Billing & licensing → Usage / Budgets and alerts:
   фильтр GitHub Actions; проверить payment failure, расход минут/хранилища и
   блокирующий budget. Не менять платный лимит без отдельного решения владельца.
4. Запустить новый run с исправленным YAML через разрешённый push/PR либо Actions →
   Verify website and backend → Run workflow (когда workflow доступен в default
   branch). Re-run старого SHA повторно проверит старую ошибочную конфигурацию.

Источники: [доступность контекстов](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability),
[permissions Actions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository),
[billing Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions),
[Node 20 в Actions больше недоступен](https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/).
