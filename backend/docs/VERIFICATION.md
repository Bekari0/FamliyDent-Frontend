# Проверки и границы подтверждения

Проверять исходный код, production build и внешний fallback отдельно от
развёртывания. Успешные локальные тесты не подтверждают DNS/TLS, доступность VPS,
restore MongoDB или реальные HTTP-приёмник бота. Подробные машинные результаты
хранить вне Git; рабочую БД и реальные уведомления в тестах не использовать.

## Воспроизводимая локальная проверка

Из корня после установки зависимостей:

```bash
npm run lint
npm test
npm run test:integration
npm run build
npm run lint:browser
MEDIA_FALLBACK_DIR=/absolute/path/to/familydent-media-fallback npm run test:browser
npm audit --omit=dev --audit-level=high
```

Browser tests требуют установленных Chromium, Firefox, WebKit Playwright
(`npx playwright install --with-deps chromium firefox webkit`) и используют сборку
`dist` с пустым `VITE_API_URL` и `NETLIFY=false`. Fullstack browser-сценарии
используют временный replica set и настоящий API за локальным proxy, включая
мобильный WebKit; bot/worker отключены, внешние запросы блокируются.
Интеграционные тесты должны использовать только временный изолированный
MongoDB replica set; первый запуск может потребовать загрузки бинарника.
Не подставлять рабочий URI для обхода проблем тестового окружения.
Фиксировать версию Node, дату, фактический результат и причины пропусков;
успешная сборка не заменяет security audit или приёмку развёртывания.

## Проверки с отдельным согласованием

`db:verify` читает настроенную БД; `db:smoke` обращается к readiness и публичному
контенту и не создаёт заявки, но API может обновлять rate-limit counters.
Сначала подтвердить целевой сайт/базу и разрешение. Не запускать seed, миграцию,
admin:create или тестовые формы на рабочем окружении в рамках обычных тестов.

На изолированных данных проверить auth/CSRF/Origin, роли, скрытие черновиков,
валидаторы, атомарность заявки/outbox, дедупликацию бота, и восстановление аренды outbox.
Сценарий отказа R2 и видео описан в [MEDIA](../../docs/MEDIA.md).
Фактические HTTPS, Caddy mount, restore drill и HTTP-приёмник ботаs принимаются
отдельно после развёртывания по [PRODUCTION](PRODUCTION.md).
