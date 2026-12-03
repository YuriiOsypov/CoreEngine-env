# EnvironmentEngine

Sibling ops tool for [CoreEngine](../coreEngine) (same family as ScheduleEngine / ArchiveEngine). Repo folder / GitHub name may remain **`CoreEngine-env`**; product name is **EnvironmentEngine**.

It talks to two BFF installs over the snapshot API. It never opens Postgres. Snapshot apply/export stay in CoreEngine (`crm-bff`); this project only orchestrates seed / diff / config-only deploy.

| Step | Direction | What moves |
|------|-----------|------------|
| Seed sandbox | Production → Sandbox | Full configuration + optional selected business objects |
| Diff | Sandbox vs Production | Stable-key configuration differences |
| Deploy | Sandbox → Production | Configuration only (no business rows) |

Git domain packs (`supabase/domains/*`) remain the cold-start path. This tool is for live instance operations.

## Setup

```bash
cd ../CoreEngine-env
cp .env.example .env
npm install
```

Fill `.env`:

- `PRODUCTION_URL` / `SANDBOX_URL` — BFF base URLs (no trailing slash)
- Either paste `PRODUCTION_TOKEN` / `SANDBOX_TOKEN` (admin Bearer JWT), or set email/password pairs for local login
- Sandbox BFF must run with `APP_ENV=sandbox` so the UI banner shows and record import is allowed

## CLI

```bash
npm run status
npm run seed -- --config-only
npm run seed -- --entities item_group,variant,item
npm run diff
npm run deploy -- --yes
```

`deploy` requires `--yes` after you have reviewed `diff`. Deploy is blocked when `kernelMigrations` differ.

## UI

```bash
npm run ui
# http://127.0.0.1:4100
```

Use the UI to pick a root object, check related objects, seed the sandbox, compare, and confirm deploy. Destructive changes ask for a second browser confirm.

## API used on CoreEngine

- `GET /api/v1/snapshot`
- `GET /api/v1/snapshot/relations?entity=`
- `POST /api/v1/snapshot/records`
- `POST /api/v1/snapshot/records/import` (sandbox only)
- `POST /api/v1/snapshot/apply` (configuration only; refuses `records`)

CoreEngine docs: [`docs/environment-snapshot.md`](../coreEngine/docs/environment-snapshot.md).
