# R2 и внешний резерв медиа

Основной источник фотографий и видео — публичный HTTPS origin R2/CDN.
`MEDIA_BASE_URL` и `MEDIA_LEGACY_ORIGINS` задаются на backend; Vite получает
только публичные media-настройки, при необходимости через
`VITE_MEDIA_BASE_URL` и `VITE_MEDIA_LEGACY_ORIGINS`. Изменение build-time
настроек требует пересборки frontend. R2 API credentials браузеру не нужны.
SVG, логотипы и шрифты сохраняются как штатные ресурсы сайта.

Реализованная схема: **R2 → `/fallback/{exact manifest path}` → нейтральное
состояние**. Единственный общий источник точных соответствий frontend/backend —
[`media-fallback-manifest.ts`](../backend/src/lib/media-fallback-manifest.ts).
Путь берётся из manifest: не угадывать расширение, basename или изображение
другой услуги. Разные назначения, включая диагностические изображения,
должны сохранять отдельные соответствия. Неизвестный ресурс не получает
случайную фотографию. Кандидаты конечны, без возврата fallback URL в R2.

Fallback-медиа хранятся вне Git, `public`, Docker build context и образа.
Для Vite dev и preview целевое подключение — абсолютный внешний каталог через
`MEDIA_FALLBACK_DIR`, например:

```bash
MEDIA_FALLBACK_DIR=/srv/familydent/media-fallback npm run dev
MEDIA_FALLBACK_DIR=/srv/familydent/media-fallback npm run preview
```

Эти команды требуют подготовленный внешний каталог;
они не создают и не загружают комплект. В production Caddy должен получать
read-only bind mount `/srv/familydent/media-fallback:/media-fallback:ro` и
обслуживать `/fallback/` из него с корректным удалением URL-префикса.
Проверять доступность прямых URL, MIME, video Range 206, traversal-защиту и
невозможность выдачи manifest/контрольных файлов как произвольных ресурсов.

**Развёртывание fallback на VPS ожидается.** Подробная инструкция и результаты
приёмки комплекта ведутся в [FML-005](FML-005-FALLBACK-DEPLOYMENT.md), с актуальным общим `media-fallback-manifest.ts`; факт приёмки VPS
подтверждается только отдельной проверкой развёрнутого сайта.

Приёмка: блокировать текущие и legacy R2 origins в новом browser context,
проверять точные изображения и все видео/постеры, play/seek и нейтральное состояние
при отказе обеих веток. Проверка должна исключать скрытую помощь старых тяжёлых
оригиналов. При восстановлении R2 новый context снова использует основной origin.
Fallback не заменяет API/MongoDB и не спасает при недоступности самого VPS.

Изменение URL в MongoDB через `media:set-url` — отдельная согласуемая операция,
не часть очистки документации. Политика постоянных архивов:
[эксплуатация](OPERATIONS.md). Исторические таблицы и отчёты FML-004 сохранены
во внешнем архиве, они не являются текущим runtime manifest.
