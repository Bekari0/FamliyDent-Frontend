# VPS fallback: размещение, проверка и откат

Актуально после FML-006. Основные медиа остаются в Cloudflare R2. Код реализует
цепочку **R2 → внешний `/fallback/` → нейтральное состояние**. VPS ещё не обновлялся;
production deployment выполнять отдельно после ручного размещения пакета.

## Комплект и точные пути

Пакет FML-005 содержит 93 WebP-фотографии, 3 WebP-постера, 3 облегчённых MP4
и четыре служебных файла. Изображения вместе с постерами — 4 156 884 байта;
видео — 4 585 820 байт. Архив — 8 657 867 байт.
SHA-256 архива:
`a461f2d9aa205c833ca5bace646ed6fcaf8d441356c328817c08743770130960`.
Владелец сохранил архив вне Git. Локальная проверенная копия находится в
`/home/beka/FamilyDent-Backups/FML-006/fallback/familydent-media-fallback.tar.gz`.

Внутри папки `familydent-media-fallback/`:
`clinics/`, `doctors/`, `services/`, `results/`, `tourism/`, `posters/`, `videos/`,
`fallback-manifest.json`, `verification-report.json`, `README.md`, `SHA256SUMS`.
Покрыты все 96 R2 object keys, включая резервное изображение эндодонтии.
Услуга ради фотографии не создавалась.

Авторитетная карта комплекта — `fallback-manifest.json`: R2 object key →
относительный fallback path. Проверенная копия точных соответствий в коде:
[`media-fallback-manifest.ts`](../backend/src/lib/media-fallback-manifest.ts).
Например `results/anterior-after.jpg` → `/fallback/results/anterior-after.webp`.
Не вычислять пути заменой расширений. При смене пакета проверять manifest и
обновлять обе карты одним согласованным изменением. Бинарные файлы в Git не добавлять.

## Локальная разработка и staging

Распаковать комплект **вне репозитория**, затем проверить контрольные суммы:

```bash
mkdir -p "$HOME/FamilyDent-Media"
tar -xzf /absolute/path/familydent-media-fallback.tar.gz -C "$HOME/FamilyDent-Media"
cd "$HOME/FamilyDent-Media/familydent-media-fallback"
sha256sum -c SHA256SUMS
```

В корневом `.env` установить абсолютный путь:

```dotenv
MEDIA_FALLBACK_DIR=/absolute/path/FamilyDent-Media/familydent-media-fallback
```

`npm run dev:web` и `npm run preview` раздают allowlisted `/fallback/` через Vite
из внешней папки. Поддерживаются HEAD, MIME, video Range 206, проверка реального
пути с запретом выхода через symlink. Manifest, README и произвольные файлы
по HTTP не публикуются. Если папка не задана или файла нет — 404 и нейтральное
состояние компонента. Отсутствие папки не мешает R2 оставаться основным источником.

Для браузерных тестов со **настоящими** медиа:

```bash
MEDIA_FALLBACK_DIR=/absolute/path/FamilyDent-Media/familydent-media-fallback npm run media:verify-fallback
npm run build
MEDIA_FALLBACK_DIR=/absolute/path/FamilyDent-Media/familydent-media-fallback npm run test:browser
```

В CI используется `npm run test:media:fixtures`: FFmpeg создаёт маленькие серые
тестовые фото и видео в пустой внешней папке `MEDIA_FALLBACK_DIR`. Это проверка
механизма, не качества реальных медиа. **Не размещать synthetic fixtures на VPS.**
Нужен установленный FFmpeg с libx264/WebP; `FFMPEG_PATH` позволяет указать бинарник.

## Перенос на VPS через SCP

Перед выполнением получить отдельное разрешение на deployment. Подставить
реальный SSH host/user/port; пароли и приватные ключи в команды не включать.

```bash
VPS_USER=deploy
VPS_HOST=YOUR_VPS_HOST
VPS_SSH_PORT=22
ARCHIVE=/absolute/permanent/path/familydent-media-fallback.tar.gz
scp -P "$VPS_SSH_PORT" "$ARCHIVE" "$ARCHIVE.sha256" "$VPS_USER@$VPS_HOST:/tmp/"
ssh -p "$VPS_SSH_PORT" "$VPS_USER@$VPS_HOST"
```

На VPS сверить sidecar с известным SHA выше. Просмотреть список: только ожидаемая
корневая папка, без абсолютных путей, `..`, symlink и посторонних файлов.
Следующие команды предполагают **первичное размещение в пустой каталог**:

```bash
cd /tmp
sha256sum -c familydent-media-fallback.tar.gz.sha256
tar -tzf familydent-media-fallback.tar.gz
sudo install -d -o root -g root -m 0755 /srv/familydent/media-fallback
sudo tar --no-same-owner --no-same-permissions \
  -xzf /tmp/familydent-media-fallback.tar.gz \
  -C /srv/familydent/media-fallback --strip-components=1
sudo chown -R root:root /srv/familydent/media-fallback
sudo find /srv/familydent/media-fallback -type d -exec chmod 0755 {} +
sudo find /srv/familydent/media-fallback -type f -exec chmod 0644 {} +
cd /srv/familydent/media-fallback
sha256sum -c SHA256SUMS
```

Не использовать `chmod 777`. Папка содержит только публичные медиа и служебные
контрольные файлы, без резервных копий БД или credentials. Для обновлений сначала
проверять новый release в отдельной папке, сохранять прежнюю и пересоздавать Caddy
после переключения bind source: старый контейнер может удерживать прежний inode.
Не распаковывать новый комплект поверх работающего без staging-проверки.

## Docker Compose и Caddy

В [`backend/deploy/compose.yml`](../backend/deploy/compose.yml) уже предусмотрен
read-only bind mount Caddy:

```yaml
- type: bind
  source: ${MEDIA_FALLBACK_DIR:-/srv/familydent/media-fallback}
  target: /media-fallback
  read_only: true
  bind:
    create_host_path: false
```

В `backend/deploy/.env` задать `MEDIA_FALLBACK_DIR=/srv/familydent/media-fallback`.
Образ backend не содержит fallback-бинарников и не требует этого volume.
Существующие Caddy certificate volumes и backend proxy сохранены.
Проверить существование host directory отдельно, даже если версия Compose
не обеспечивает отказ при отсутствующем bind source.

[`Caddyfile`](../backend/deploy/Caddyfile) уже содержит `handle_path /fallback/*`:
префикс снимается, root `/media-fallback`, разрешены WebP в ожидаемых папках и
MP4 в `videos/`; остальные пути возвращают 404. Используется file_server без
browse, заголовок `nosniff` и cache max-age 3600. Не ставить годовой immutable
cache на изменяемые имена. Fallback-запрос не должен попасть в backend SPA.

Из корня репозитория, после проверки окружения:

```bash
docker compose --env-file backend/deploy/.env --env-file backend/.env \
  -f backend/deploy/compose.yml config --quiet
docker compose --env-file backend/deploy/.env --env-file backend/.env \
  -f backend/deploy/compose.yml run --rm --no-deps caddy \
  validate --config /etc/caddy/Caddyfile --adapter caddyfile
# Только после разрешения и ручного размещения пакета:
docker compose --env-file backend/deploy/.env --env-file backend/.env \
  -f backend/deploy/compose.yml up -d --no-deps caddy
```

При первом выпуске FML-006 отдельно согласованно собрать/обновить backend image;
одного reload Caddy недостаточно для добавления bind mount или обновления кода.
Не печатать полный rendered Compose: он может содержать secrets.

```bash
SITE_ORIGIN=https://YOUR_DOMAIN
curl -fsSI "$SITE_ORIGIN/fallback/doctors/nurov-dilshod.webp"
curl -fsS -D - -H 'Range: bytes=0-31' \
  "$SITE_ORIGIN/fallback/videos/about-family-dent.mp4" -o /tmp/fallback-range.bin
wc -c /tmp/fallback-range.bin
curl -s -o /dev/null -w '%{http_code}\n' "$SITE_ORIGIN/fallback/fallback-manifest.json"
curl -s -o /dev/null -w '%{http_code}\n' "$SITE_ORIGIN/fallback/unknown.webp"
```

Ожидается HTTPS, `image/webp`, для видео 206 / `video/mp4` / 32 байта и Content-Range;
служебные/отсутствующие файлы — 404. Проверить traversal-URL с `curl --path-as-is`.

## Механизм MediaImage / MediaVideo

Общие manifests сохраняют старые локальные пути **как логические идентификаторы**
контента: эти строки в MongoDB/seed не являются запросами к удалённым оригиналам.
Resolver переводит их в основной CDN origin; без настроенного origin — сразу
в точный VPS fallback. Origin управляется `MEDIA_BASE_URL` и legacy origins;
смена домена не требует изменения mappings в БД.

`localMediaFallback` выбирает точный R2 key, затем `/fallback/` из общей карты.
Backend выдаёт те же адреса в API `mediaFallbacks`. Frontend доверяет только
allowlist fallback-путей; карта сборки имеет приоритет над старыми API metadata.
Повторного запроса удалённого полноразмерного оригинала в цепочке нет.

MediaImage заканчивает цепочку нейтральным SVG. MediaVideo использует независимый
poster fallback, сохраняет play/seek intent и watchdog при зависании CDN;
если оба видеоисточника недоступны, остаётся poster/нейтральное состояние без
повторных запросов. Native размеры, lazy loading, preload и layout сохранены.
Повреждённый `clinic_about.jpg` в старых данных резолвится в нейтральную заглушку,
без случайной фотографии. Внешние Pexels/Instagram не мигрировали в этот комплект.
CSP `'self'` разрешает `/fallback/`; расширять её до `*` не требуется.

## Приёмка при полном отказе R2

В новом browser context отключить cache/Service Worker и блокировать текущий и
все legacy R2 origins. Разрешить API и `/fallback/` на staging. Автоматический
Playwright использует изолированные seed fixtures и не отправляет реальные заявки.

1. Проверить все публичные страницы, service/blog detail, галереи, before/after,
   doctors, tourism и lazy-картинки. Нужны корректные фото, не только neutral.
2. Проверить загрузку всех 96 WebP из комплекта, play/seek всех трёх видео и Range.
3. Проверить Network: ни одного запроса к удалённым `/images/...` / `/videos/...`
   оригиналам. Для покрытых ресурсов — `/fallback/` и успешное декодирование.
4. Заблокировать также `/fallback/`: нейтральные изображения/постеры, конечное
   состояние видео, без повторных циклов и JavaScript errors.
5. В новом контексте разрешить R2: первым используется CDN. Проверить медленный
   ответ/остановку playback, восстановление времени и отсутствие новых заявок.
6. Повторить на реально развёрнутом staging с CSP/Caddy/API, затем после разрешения
   на VPS. Локальный preview не подтверждает доступность VPS из России/Таджикистана.

Сам fallback на том же VPS не спасает при отказе VPS, API или DNS. Качество
облегчённых видео предназначено для резервного режима.

## Оригиналы, удаление и откат

Оригиналы уже архивированы и восстановление всех 100 файлов проверено:
`/home/beka/FamilyDent-Backups/FML-006/originals/familydent-original-media.tar.gz`.
Рядом находятся sidecar checksum и `SHA256SUMS.json`. Исторические retention и
mapping-отчёты сохранены в `previous-work-materials.tar.gz` там же, вне Git.

Удаление в FML-006 разрешено только для покрытых точными maps оригиналов после
локального outage-теста. Не удалять fonts, logos, SVG и иконки. Повторно не добавлять
медиа из архива в Git. Перед выпуском на VPS обязательно разместить fallback,
проверить его и сохранить предыдущий application image.

Для отката — прежний image/config и прежний fallback release, с пересозданием
Caddy при смене bind source. При необходимости восстановить оригиналы из архива
в изолированную копию предыдущего релиза, сверить SHA-256 и отдельно согласовать
развёртывание. Не откатывать FML-004 MongoDB mappings ради статического fallback.

Источники конфигурации: [Caddy handle_path](https://caddyserver.com/docs/caddyfile/directives/handle_path),
[file_server](https://caddyserver.com/docs/caddyfile/directives/file_server),
[Docker bind mounts](https://docs.docker.com/engine/storage/bind-mounts/).
