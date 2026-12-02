# FML-004 — Cloudflare R2 Media Integration

Дата: 2 декабря 2026. Ветка: `FML-004`. **Интеграция применена к реальной базе `familydent_web` и проверена через production backend с этой БД.** Merge в develop и публикация сайта не выполнялись.

## Результат

- Применён согласованный план: **86 обновлений media_assets, 9 новых mappings, 1 изменение image существующей услуги**. Все изменения вошли в одну транзакцию; rollback не потребовался.
- В реальной БД **96 уникальных localPath: 95 ready и 1 pending_upload** (`/images/clinic_about.jpg`). ID существующих записей сохранены.
- Названия, slug, ID, описания и остальные данные 12 услуг сохранены. У комплексной диагностики изменены только image и служебный updatedAt; связь media_assets.references перенесена к отдельному изображению.
- Клиническая БД не читалась и не изменялась. Seed повторно не запускался. Файлы в R2 не загружались, не удалялись, API-ключи R2 не использовались.
- Общий публичный MEDIA_BASE_URL активирован в локальном backend/.env; frontend собирается с тем же значением через Vite. Этот локальный env, credentials и backups исключены из Git.
- Локальные оригиналы, SVG, логотипы и шрифты сохранены.

Машинные результаты: [миграция](FML-004-migration-result.json), [целостность реальной БД](FML-004-database-verification.json), [реальный API и браузер](FML-004-real-api-verification.json), [HTTP R2](FML-004-media-verification.json), [внешние/несопоставленные изображения](FML-004-unmapped-media-verification.json).

## 1. Инвентаризация

| Показатель | Результат |
|---|---:|
| Локальные фотографии | 92 |
| Локальные видео MP4 | 3 |
| Локальные SVG, вне миграции | 5 |
| Размер 100 public-медиа | 44 268 309 байт |
| Локальные WOFF2, вне миграции | 20 / 602 280 байт |
| Предоставленные и проверенные R2 objects | 96 |
| Облачные изображения / видео | 93 / 3 |
| Размер R2 objects | 21 653 806 байт |
| Активно сопоставленные cloud objects | 95 |
| Сопоставленные физические локальные оригиналы | 94 |
| Дополнительный логический путь комплексной диагностики | 1 |
| Резервный облачный файл без существующей услуги | services/endodontics.webp |
| Несопоставленный локальный файл | /images/clinic_about.jpg |

Проверены HTTPS, HEAD/GET, MIME, размер, сигнатура и SHA-256 всех 96 объектов. Перед apply повторно проверены все 95 используемых объектов и совпадение с согласованными SHA-256. Для 3 MP4 подтверждены Range 206, Content-Range и соответствие Range-байтов полному GET. Все 93 изображения декодированы реальным Chromium; все 3 видео воспроизводились и перематывались.

Полная таблица: [FML-004-media-mapping.csv](FML-004-media-mapping.csv). public URL = MEDIA_BASE_URL + `/` + objectKey. Manifest содержит ключи, не десятки повторений базового URL в компонентах.

## 2. Сопоставление всех 96 объектов

Публичный URL каждой строки = `MEDIA_BASE_URL + / + objectKey`; проверенная база: `https://pub-065add32ed7e4fd7a354deb464925f28.r2.dev`.

«Одинаковые байты» означает SHA-256; «имя/конвертация» — уникальное сохранённое имя из предоставленного владельцем полного списка; «назначение услуги» — отдельное подтверждение владельца. Случайные фотографии не подставлялись.

| Ключ R2 | Старый путь / назначение | Основание |
|---|---|---|
| `clinics/about-family-dent-reception.webp` | `/images/about-family-dent-reception.jpg` | Уникальное имя / конвертация |
| `clinics/ayni-1.webp` | `/images/clinic-tour/ayni-1.webp` | Одинаковые байты |
| `clinics/ayni-2.webp` | `/images/clinic-tour/ayni-2.webp` | Одинаковые байты |
| `clinics/ayni-3.webp` | `/images/clinic-tour/ayni-3.webp` | Одинаковые байты |
| `clinics/ayni-4.webp` | `/images/clinic-tour/ayni-4.webp` | Одинаковые байты |
| `clinics/ayni-5.webp` | `/images/clinic-tour/ayni-5.webp` | Одинаковые байты |
| `clinics/ayni-6.webp` | `/images/clinic-tour/ayni-6.webp` | Одинаковые байты |
| `clinics/ayni-7.webp` | `/images/clinic-tour/ayni-7.webp` | Одинаковые байты |
| `clinics/ayni-8.webp` | `/images/clinic-tour/ayni-8.webp` | Одинаковые байты |
| `clinics/ayni-9.webp` | `/images/clinic-tour/ayni-9.webp` | Одинаковые байты |
| `clinics/ayni-10.webp` | `/images/clinic-tour/ayni-10.webp` | Одинаковые байты |
| `clinics/ayni-11.webp` | `/images/clinic-tour/ayni-11.webp` | Одинаковые байты |
| `clinics/ayni-12.webp` | `/images/clinic-tour/ayni-12.webp` | Одинаковые байты |
| `clinics/ayni-13.webp` | `/images/clinic-tour/ayni-13.webp` | Одинаковые байты |
| `clinics/ayni-14.webp` | `/images/clinic-tour/ayni-14.webp` | Одинаковые байты |
| `clinics/ayni-15.webp` | `/images/clinic-tour/ayni-15.webp` | Одинаковые байты |
| `clinics/ayni-16.webp` | `/images/clinic-tour/ayni-16.webp` | Одинаковые байты |
| `clinics/ayni-17.webp` | `/images/clinic-tour/ayni-17.webp` | Одинаковые байты |
| `clinics/ayni-18.webp` | `/images/clinic-tour/ayni-18.webp` | Одинаковые байты |
| `clinics/clinic-exterior-poster.webp` | `/images/clinic-exterior-poster.png` | Уникальное имя / конвертация |
| `clinics/family-dent-2-reception.webp` | `/images/family-dent-2-reception.jpg` | Уникальное имя / конвертация |
| `clinics/molodezhny-1.webp` | `/images/clinic-tour/molodezhny-1.webp` | Одинаковые байты |
| `clinics/molodezhny-2.webp` | `/images/clinic-tour/molodezhny-2.webp` | Одинаковые байты |
| `clinics/molodezhny-3.webp` | `/images/clinic-tour/molodezhny-3.webp` | Одинаковые байты |
| `clinics/molodezhny-4.webp` | `/images/clinic-tour/molodezhny-4.webp` | Одинаковые байты |
| `clinics/molodezhny-5.webp` | `/images/clinic-tour/molodezhny-5.webp` | Одинаковые байты |
| `clinics/molodezhny-6.webp` | `/images/clinic-tour/molodezhny-6.webp` | Одинаковые байты |
| `clinics/molodezhny-7.webp` | `/images/clinic-tour/molodezhny-7.webp` | Одинаковые байты |
| `doctors/abdullozoda-muhibullo.webp` | `/images/doctors/abdullozoda-muhibullo.webp` | Одинаковые байты |
| `doctors/ahmedova-ruhshona.webp` | `/images/doctors/ahmedova-ruhshona.webp` | Одинаковые байты |
| `doctors/ashrapov-bahromiddin.webp` | `/images/doctors/ashrapov-bahromiddin.webp` | Одинаковые байты |
| `doctors/bafoev-haet.webp` | `/images/doctors/bafoev-haet.webp` | Одинаковые байты |
| `doctors/bashirov-amin.webp` | `/images/doctors/bashirov-amin.webp` | Одинаковые байты |
| `doctors/farahnush-farruhovna.webp` | `/images/doctors/farahnush-farruhovna.webp` | Уникальное имя / конвертация |
| `doctors/holov-kamol.webp` | `/images/doctors/holov-kamol.webp` | Уникальное имя / конвертация |
| `doctors/ismoilov-muhammad.webp` | `/images/doctors/ismoilov-muhammad.webp` | Одинаковые байты |
| `doctors/kahorzoda-nozanin.webp` | `/images/doctors/kahorzoda-nozanin.webp` | Одинаковые байты |
| `doctors/khalifaev-romiz.webp` | `/images/doctors/khalifaev-romiz.webp` | Уникальное имя / конвертация |
| `doctors/kosimi-husrav.webp` | `/images/doctors/kosimi-husrav.webp` | Одинаковые байты |
| `doctors/latifzoda-mehrona.webp` | `/images/doctors/latifzoda-mehrona.webp` | Уникальное имя / конвертация |
| `doctors/lutfonov-behruz.webp` | `/images/doctors/lutfonov-behruz.webp` | Одинаковые байты |
| `doctors/masrur-mamadayozov.webp` | `/images/doctors/masrur-mamadayozov.webp` | Одинаковые байты |
| `doctors/murzaev-sandzhar.webp` | `/images/doctors/murzaev-sandzhar.webp` | Одинаковые байты |
| `doctors/nazarov-somon.webp` | `/images/doctors/nazarov-somon.webp` | Одинаковые байты |
| `doctors/nurov-alisher.webp` | `/images/doctors/nurov-alisher.webp` | Одинаковые байты |
| `doctors/nurov-dilshod.webp` | `/images/doctors/nurov-dilshod.webp` | Одинаковые байты |
| `doctors/nurullaev-timur.webp` | `/images/doctors/nurullaev-timur.webp` | Одинаковые байты |
| `doctors/rashidova-nodira.webp` | `/images/doctors/rashidova-nodira.webp` | Одинаковые байты |
| `doctors/razakov-parviz.webp` | `/images/doctors/razakov-parviz.webp` | Одинаковые байты |
| `doctors/saisharifova-sarvinoz.webp` | `/images/doctors/saisharifova-sarvinoz.webp` | Одинаковые байты |
| `doctors/sharipova-nozanin.webp` | `/images/doctors/sharipova-nozanin.webp` | Уникальное имя / конвертация |
| `doctors/shodmonov-sabur.webp` | `/images/doctors/shodmonov-sabur.webp` | Уникальное имя / конвертация |
| `doctors/shukurov-doniyor.webp` | `/images/doctors/shukurov-doniyor.webp` | Уникальное имя / конвертация |
| `doctors/umarova-nigina.webp` | `/images/doctors/umarova-nigina.webp` | Одинаковые байты |
| `results/all-on-4-after.jpg` | `/images/results/all-on-4-after.jpg` | Одинаковые байты |
| `results/all-on-4-before.jpg` | `/images/results/all-on-4-before.jpg` | Одинаковые байты |
| `results/anterior-after.jpg` | `/images/results/anterior-after.jpg` | Одинаковые байты |
| `results/anterior-before.jpg` | `/images/results/anterior-before.jpg` | Одинаковые байты |
| `results/hygiene-after.jpg` | `/images/results/hygiene-after.jpg` | Одинаковые байты |
| `results/hygiene-before.jpg` | `/images/results/hygiene-before.jpg` | Одинаковые байты |
| `results/restoration-after.jpg` | `/images/results/restoration-after.jpg` | Одинаковые байты |
| `results/restoration-before.jpg` | `/images/results/restoration-before.jpg` | Одинаковые байты |
| `results/transformation-after.jpg` | `/images/results/transformation-after.jpg` | Одинаковые байты |
| `results/transformation-before.jpg` | `/images/results/transformation-before.jpg` | Одинаковые байты |
| `services/aesthetics.webp` | `/images/services/DSC08253.webp` | Назначение услуги подтверждено |
| `services/cleaning.webp` | `/images/services/DSC08254.webp` | Назначение услуги подтверждено |
| `services/complex.webp` | `/images/services/DSC08274.webp → отдельный логический путь комплексной диагностики` | Назначение услуги подтверждено |
| `services/diagnostics-tmj.webp` | `/images/services/DSC08324.webp` | Назначение услуги подтверждено |
| `services/diagnostics.webp` | `/images/services/DSC08274.webp` | Назначение услуги подтверждено |
| `services/diode_laser.webp` | `/images/services/DSC08279.webp` | Одинаковые байты |
| `services/endodontics.webp` | `—` | Новый ресурс; пока не используется |
| `services/implantation.webp` | `/images/services/DSC08304.webp` | Назначение услуги подтверждено |
| `services/orthodontics.webp` | `/images/services/DSC08303.webp` | Одинаковые байты |
| `services/pediatric.webp` | `/images/services/DSC08681.webp` | Одинаковые байты |
| `services/prosthetics.webp` | `/images/services/DSC08275.webp` | Одинаковые байты |
| `services/surgery.webp` | `/images/services/DSC08669.webp` | Назначение услуги подтверждено |
| `services/therapy.webp` | `/images/services/DSC08348.webp` | Назначение услуги подтверждено |
| `tourism/fann-mountains.webp` | `/images/tourism/fann-mountains.png` | Уникальное имя / конвертация |
| `tourism/hero-dushanbe.webp` | `/images/tourism/hero-dushanbe.jpg` | Уникальное имя / конвертация |
| `tourism/hero-fann.webp` | `/images/tourism/hero-fann.jpg` | Уникальное имя / конвертация |
| `tourism/hero-iskanderkul.webp` | `/images/tourism/hero-iskanderkul.jpg` | Уникальное имя / конвертация |
| `tourism/hero-karakul.webp` | `/images/tourism/hero-karakul.jpg` | Уникальное имя / конвертация |
| `tourism/hero-sughd.webp` | `/images/tourism/hero-sughd.jpg` | Уникальное имя / конвертация |
| `tourism/pamir-highway.webp` | `/images/tourism/places/pamir-highway.png` | Уникальное имя / конвертация |
| `tourism/pamir-road.webp` | `/images/tourism/pamir-road.png` | Уникальное имя / конвертация |
| `tourism/presentation-package-1.webp` | `/images/tourism/packages/presentation-package-1.jpeg` | Уникальное имя / конвертация |
| `tourism/presentation-package-2.jpeg` | `/images/tourism/packages/presentation-package-2.jpeg` | Одинаковые байты |
| `tourism/presentation-package-3.jpeg` | `/images/tourism/packages/presentation-package-3.jpeg` | Одинаковые байты |
| `tourism/presentation-package-4.jpeg` | `/images/tourism/packages/presentation-package-4.jpeg` | Одинаковые байты |
| `tourism/sarazm.webp` | `/images/tourism/places/sarazm.png` | Уникальное имя / конвертация |
| `tourism/sarez-lake.webp` | `/images/tourism/places/sarez-lake.png` | Уникальное имя / конвертация |
| `tourism/seven-lakes.webp` | `/images/tourism/places/seven-lakes.png` | Уникальное имя / конвертация |
| `tourism/wakhan-valley.webp` | `/images/tourism/places/wakhan-valley.png` | Уникальное имя / конвертация |
| `videos/3d-tomography.mp4` | `/videos/3d-tomography.mp4` | Одинаковые байты |
| `videos/about-family-dent.mp4` | `/videos/about-family-dent.mp4` | Одинаковые байты |
| `videos/familydent.mp4` | `/videos/familydent.mp4` | Одинаковые байты |


## 3. Переименования и исключения

- Фото clinic-tour перенесены в `clinics/`, имена ayni/molodezhny сохранены. Reception/poster JPG/PNG заменены WebP.
- Туристические JPG/PNG преимущественно стали WebP; подпапки places/packages убраны из ключей. Пакеты 2–4 остаются JPEG, пакет 1 стал WebP.
- Услуги сопоставлены **по назначению, отдельно подтверждённому владельцем**. Старый therapy-файл совпадал с cleaning.webp, implantation-файл — с complex.webp; эти побайтовые совпадения не использованы вопреки назначению. Терапия получает therapy.webp, имплантация — implantation.webp.
- `laboratory` → diagnostics.webp; `comprehensive-diagnostics` → complex.webp. Ранее обе услуги использовали DSC08274.webp. Для второй введён логический `/images/services/comprehensive-diagnostics.webp`, fallback — прежний DSC08274.webp. Физический новый локальный файл не создавался.
- `hygiene` → cleaning.webp, `diode-laser` → diode_laser.webp, `diagnostics-tmj` → diagnostics-tmj.webp; slug услуг не изменены.
- **Эндодонтия не найдена** среди существующих услуг реальной БД. endodontics.webp проверен и оставлен в резерве; новая услуга не создавалась.
- Для clinic_about.jpg нет идентичного SHA-256 или однозначного имени в manifest. Он и его запись pending_upload оставлены без изменения.
- Проверены **16 Pexels URL**: 15 HTTP 200, 1 прежний HTTP 404 (equipment photo 6627618). Идентичных R2 объектов не найдено; после конвертации отличающийся hash не исключает визуального сходства, поэтому без подтверждённого соответствия все 16 исходных ссылок сохранены. Это 6 equipment, 8 team_members, 2 articles.
- Два Instagram embed остаются внешними; consent gate сохранён. Неподтверждённые изображения не заменялись случайными фотографиями.

## 4. Реальное изменение MongoDB и сохранность данных

Целевая база: **familydent_web**. Согласованный hash:

`0fe95733c183ab4122a777fe6f28228d5e93840eb2f5b4c0b5712b80b44cc168`

Существующие media_assets получили только cloudUrl/status/updatedAt; у старой общей картинки обновлены references. Новые mappings покрывают восемь ранее захардкоженных ресурсов и один логический путь:

- `/images/about-family-dent-reception.jpg` → `clinics/about-family-dent-reception.webp`.
- `/images/clinic-exterior-poster.png` → `clinics/clinic-exterior-poster.webp`.
- `/images/family-dent-2-reception.jpg` → `clinics/family-dent-2-reception.webp`.
- `/images/services/comprehensive-diagnostics.webp` → `services/complex.webp`.
- `/images/tourism/fann-mountains.png` → `tourism/fann-mountains.webp`.
- `/images/tourism/pamir-road.png` → `tourism/pamir-road.webp`.
- `/videos/3d-tomography.mp4` → `videos/3d-tomography.mp4`.
- `/videos/about-family-dent.mp4` → `videos/about-family-dent.mp4`.
- `/videos/familydent.mp4` → `videos/familydent.mp4`.

В services изменены image и updatedAt только записи srv-comprehensive-diagnostics. Сверка с полным backup подтвердила:

- сохранность всех 87 исходных media_assets ID и полей вне согласованного scope;
- сохранность всех 12 services документов вне согласованных image/updatedAt;
- отсутствие иных изменений в 27 коллекциях сайта;
- отсутствие дубликатов: 96 документов / 96 уникальных localPath.

Служебные rate_limits исключены из сравнения: GET-запросы реального API штатно обновляют эти счётчики. Реальных регистраций, заявок, уведомлений, AI-запросов и выполнения worker не было. `npm run db:verify` на реальной familydent_web прошёл: валидаторы, документы, индексы/TTL и media references корректны.

Мигратор read-only по умолчанию. Apply требует явного --apply, точной БД и hash; повторно проверяет объекты, отказывается перетирать изменения после dry-run и использует транзакцию. Исправлены крайние случаи rollback без поля references и переноса references для уже ready mappings; добавлены проверки идемпотентности.

## 5. Backup и rollback

Все файлы ниже находятся в **backups/media/FML-004/**, имеют права 0600, не входят в Git, public, dist или Docker image:

- `website-before-apply.aes` — полный логический snapshot familydent_web до миграции: 30 коллекций / 272 документа, validators/options/indexes и BSON-типы. gzip + AES-256-GCM. Расшифровка, контрольная сумма и counts проверены.
- `website-before-apply.key` — отдельный ключ расшифровки; хранить защищённо, не публиковать. Это не R2 API key.
- `website-before-apply.json` — безопасные метаданные snapshot/контрольная сумма/количества.
- `before-mappings.ejson` — полные исходные 86 изменяемых mappings.
- `plan.ejson` — исходный согласованный dry-run.
- `applied.backup.ejson` — immutable backup применённого плана.
- `applied.backup.ejson.receipt.json` — immutable prepared receipt с точным временем записи.
- `applied.backup.ejson.committed.json` — подтверждение успешного commit транзакции.
- `backend-env.before` — защищённая исходная локальная конфигурация; содержит credentials, поэтому не выводить/не публиковать.

Полный backup — Extended JSON snapshot, **не mongodump archive**. Инструмент сохранён: `backend/scripts/backup-website.ts`. Offline-проверка без подключения MongoDB:

```bash
node --import tsx backend/scripts/backup-website.ts \
  --verify backups/media/FML-004/website-before-apply
```

Ключ и зашифрованную копию сохранить также в согласованном независимом защищённом месте. Расположение обоих файлов на одном VPS не заменяет disaster recovery. Восстановление полного snapshot в новую изолированную базу в этом этапе не выполнялось; транзакционный rollback mappings/relink проверен integration-тестами.

Откат именно применённого media-плана, без восстановления старой БД поверх новых заявок:

```bash
node --import tsx backend/scripts/set-media-url.ts --rollback \
  --plan backups/media/FML-004/plan.ejson \
  --expect-database familydent_web \
  --approve 0fe95733c183ab4122a777fe6f28228d5e93840eb2f5b4c0b5712b80b44cc168 \
  --backup backups/media/FML-004/applied.backup.ejson
```

После rollback убрать MEDIA_BASE_URL для возврата к локальной delivery и пересобрать frontend. Скрипт отказывается перетирать последующие правки; при конфликте требуется анализ, а не восстановление всей БД. Реальный rollback не потребовался и не запускался.

## 6. Единая конфигурация и delivery

Основной источник — `backend/.env`:

```dotenv
MEDIA_BASE_URL=https://pub-065add32ed7e4fd7a354deb464925f28.r2.dev
MEDIA_LEGACY_ORIGINS=
```

Vite получает только публичные MEDIA_* из backend env. Публичные VITE_MEDIA_BASE_URL / VITE_MEDIA_LEGACY_ORIGINS оставлены как необязательные overrides для отдельной статической сборки. MongoDB URI, пароли и интеграционные ключи в frontend не передаются. Runtime/public API используют тот же base; Docker/Compose передают public build args, env-файл в image не копируется.

```bash
docker compose --env-file backend/deploy/.env --env-file backend/.env \
  -f backend/deploy/compose.yml build
```

Docker в текущем окружении отсутствует: контейнерный запуск этой командой не проверялся.

- media-manifest.ts хранит только проверенные object keys и явный fallback логического пути.
- media-policy.ts проверяет HTTPS origins/keys и запрещает traversal/userinfo/query для конфигурации и новых mappings; неизвестные медиа не угадываются.
- content/service.ts использует существующие media_assets.ready и отдаёт mediaFallbacks отдельно от content-документов.
- MediaImage/MediaVideo применены к DB-карточкам, hero, backgrounds, Motion images, posters и видео. Сохранены native dimensions/loading/decoding/preload/controls/refs, анимации, reduced motion и Save-Data.
- Fallback фото: cloud → свой оригинал → нейтральная заглушка, без циклов. У видео есть свой оригинал и независимый poster fallback; повторные обычные renders не перезапускают playback.
- Watchdog видео покрывает отсутствие metadata и остановку прогресса после metadata/во время просмотра; не запускает загрузку preload=none заранее. При fallback сохраняется позиция/состояние воспроизведения, насколько позволяет браузер.
- Production CSP разрешает текущий CDN, явно заданные legacy origins и оставшиеся необходимые внешние изображения. Реальная браузерная проверка не обнаружила CSP violations.

### Замена на собственный CDN

После настройки custom domain/TLS и проверки одинаковых object keys:

```dotenv
MEDIA_BASE_URL=https://media.ВАШ-ДОМЕН
MEDIA_LEGACY_ORIGINS=https://pub-065add32ed7e4fd7a354deb464925f28.r2.dev
```

Пересобрать frontend, перезапустить backend. Сохранённые absolute cloudUrl старого origin разрешаются на новый по object key; массовые UPDATE MongoDB и правки компонентов не нужны. Старый origin оставить в legacy-list для cached responses; до отключения r2.dev перепроверить TLS/CSP/cache/Range и доступность из целевых сетей.

## 7. Итоги проверок

| Проверка | Результат |
|---|---|
| TypeScript frontend/backend | Passed |
| TypeScript browser scripts/tests | Passed |
| Unit tests | **43 passed: 19 frontend + 24 backend** |
| Integration tests | **25 passed**, изолированный MongoDB replica set |
| Playwright | **117 passed**, включая отказ CDN, API fallback, локальное видео и stalled playback без error |
| Production build | Passed, base взят из активного backend/.env |
| Реальный API + MongoDB | **18 content API**, без mocks/snapshots |
| Реальные страницы/aliases | **29**, 0 JS errors, 0 CSP errors |
| R2 image decoding | **93/93** |
| R2 videos | **3/3** playback + seek; длительности 36,3s / 67s / 34,4s |
| Битые мигрированные фото/видео | **0** |
| Проверка реальной MongoDB schema/index/reference | Passed |
| Целостность вне scope миграции | Passed |
| Реальные заявки/уведомления/AI/worker | **0** |

Для реальной проверки использовался локальный HTTPS endpoint с production middleware и фактической обновлённой familydent_web; изменяющие HTTP-запросы дополнительно блокировались, worker не запускался. Сертификат loopback был тестовым; это не подтверждение TLS будущего публичного домена. Media-таблица и источники API не подменялись. Логи/снимки QA не являются публикацией на Netlify.

Проверка воспроизводится через `tests/browser/verify-live-media.ts` / `npm run test:media:live` при явном MEDIA_VERIFY_BASE_URL на локальном HTTPS backend. Инструмент делает только GET/HEAD, проверяет имя базы, live API, CSP, media decode/playback и отказывается использовать публичный remote origin как тестовый API.

Chromium запущен с недостающими библиотеками из /tmp/fml004-browser-libs, без системной установки. В CI используется штатный playwright install --with-deps chromium. Временный порт browser suite не занимал чужой сервер.

## 8. Локальные и внешние ресурсы, готовность к production

**FML-004 завершена для согласованного media scope. Полная production-готовность сайта не подтверждается этим релизом.**

Сохраняются:

1. Все исходные локальные фото/видео как рабочий fallback. 94 cloud-backed физических оригинала перечислены в [local-media-retention.json](FML-004-local-media-retention.json); удалять их сейчас нельзя. Для будущего удаления нужны отдельный архив, независимая fallback-политика и отдельное согласование.
2. clinic_about.jpg — нет подтверждённого R2 соответствия.
3. 16 исходных Pexels изображений — нет подтверждённых соответствий. Из них одно существующее изображение equipment отвечает 404; безопасная заглушка предусмотрена, ссылка не заменялась случайной фотографией.
4. 2 Instagram embed, маленькие внешние UI-иконки, локальные SVG, логотипы и WOFF2.
5. endodontics.webp в R2 — резерв, услуги нет.

В live QA три немиграционных сбоя соответствуют одной старой внешней иконке 2GIS (главная и два aliases). Этот существующий декоративный ресурс не заменялся новым дизайном. Мигрированных медиа failures нет.

r2.dev пока временный origin. Доступность из реальных сетей России/Таджикистана и финальный custom domain/DNS/TLS требуют отдельной production-приёмки. Новых платных сервисов не создавалось.

Повторный production dependency audit: **6 high / 0 critical** в прежней dependency-цепочке; зависимости этой задачей не обновлялись. Эти замечания предыдущего технического аудита, Docker runtime/развёртывание и общий disaster-recovery drill остаются отдельными production-задачами. Обойти audit gate ради media-релиза не предлагалось.

## 9. Изменённые файлы

- `.env.example`
- `backend/.env.example`
- `backend/Dockerfile`
- `backend/deploy/compose.yml`
- `backend/package.json`
- `backend/scripts/backup-website.ts`
- `backend/scripts/lib/media-inventory.ts`
- `backend/scripts/lib/media-migration.ts`
- `backend/scripts/media-inventory.ts`
- `backend/scripts/seeds/services.ts`
- `backend/scripts/set-media-url.ts`
- `backend/src/app.ts`
- `backend/src/config/env.ts`
- `backend/src/lib/media-manifest.ts`
- `backend/src/lib/media-policy.ts`
- `backend/src/lib/media-probe.ts`
- `backend/src/modules/content/service.ts`
- `backend/tests/api.integration.ts`
- `backend/tests/media.test.ts`
- `docs/FML-004-MEDIA-INTEGRATION.md`
- `docs/FML-004-browser-verification.json`
- `docs/FML-004-database-verification.json`
- `docs/FML-004-local-media-retention.json`
- `docs/FML-004-media-mapping.csv`
- `docs/FML-004-media-verification.json`
- `docs/FML-004-migration-result.json`
- `docs/FML-004-real-api-verification.json`
- `docs/FML-004-unmapped-media-verification.json`
- `package.json`
- `r2-manifest.json`
- `src/components/clinic/clinic-tour.tsx`
- `src/components/home/clinic-metrics-section.test.tsx`
- `src/components/home/clinic-metrics-section.tsx`
- `src/components/home/featured-services-section.tsx`
- `src/components/results/before-after-slider.tsx`
- `src/components/reviews/video-review-card.tsx`
- `src/components/shared/editorial-page-hero.tsx`
- `src/components/shared/media.test.tsx`
- `src/components/shared/media.tsx`
- `src/components/team/doctor-card.tsx`
- `src/components/team/doctor-profile-dialog.tsx`
- `src/lib/api.ts`
- `src/lib/media.test.ts`
- `src/lib/media.ts`
- `src/pages/AboutPage.tsx`
- `src/pages/BlogPage.tsx`
- `src/pages/BlogPostPage.tsx`
- `src/pages/ServiceDetailPage.tsx`
- `src/pages/ServicesPage.tsx`
- `src/pages/TourismPage.tsx`
- `tests/browser/media.spec.ts`
- `tests/browser/verify-live-media.ts`
- `vite.config.ts`
