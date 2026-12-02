# Repository working rules

Preserve business behavior, approved content, stable IDs, routes and the existing
design unless the user explicitly authorizes a change. Read README.md and the
relevant contracts before editing. Keep API, bot and MongoDB schema contracts
consistent with implementation; do not describe pending deployment as ready.

- Never commit media binaries, report binaries, backup/dump files, archives,
  generated test artifacts or credentials. Keep permanent archives outside the
  repository under `/home/beka/FamilyDent-Backups/`, never only in `/tmp`.
  Do not remove the only copy; verify the archive before approved cleanup.
- Never expose secret values in source, docs, command arguments, output or logs.
  Redact credentials, tokens, cookies, connection strings and personal data;
  do not log request bodies. Environment templates contain safe examples only.
- Obtain explicit approval before database writes, provisioning, migration,
  seeding, account creation, restore, infrastructure changes or deployment.
  Confirm the exact target and backup/rollback plan. Do not write to the clinical
  database. API smoke reads may update persistent rate-limit counters.
- Run tests only with isolated databases, fixtures and services. Never point
  automated tests at production or use live data to bypass test failures.
- Preserve other agents' changes and untracked files. Do not rewrite history,
  force push, merge, or perform destructive Git operations without explicit
  authorization. Commit and push only when requested.
- Use the shared exact `backend/src/lib/media-fallback-manifest.ts` contract:
  R2 → `/fallback/{exact manifest path}` → neutral state. Do not guess asset names
  or substitute unrelated photos. Keep fallback media external via
  `MEDIA_FALLBACK_DIR` for Vite dev/preview and the Caddy read-only mount
  `/srv/familydent/media-fallback:/media-fallback:ro` in production.
- Keep legacy media paths in seeds/MongoDB as logical identifiers resolved by
  the manifests. They do not imply that retired public binaries must return.
  Test real external fallback bundles locally; generated gray CI fixtures must
  never be deployed as patient-facing photos.
- Report actual checks and limitations. Pending VPS fallback deployment and
  unresolved dependency problems must not be presented as production readiness.
