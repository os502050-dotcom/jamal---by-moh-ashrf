# Local PostgreSQL Test Environment

## Purpose

Defines the isolated PostgreSQL 17 container configuration reserved for local database validation. It is not a production database.

## Files

- `server-v2/docker-compose.test.yml` — tracked container definition.
- `server-v2/.env.docker.test` — local, ignored container variables; replace `CHANGE_ME` locally.
- `server-v2/.env.test` — local, ignored test connection setting; replace `CHANGE_ME` locally.

## Start

From `server-v2`, after replacing the local placeholders:

```powershell
docker compose --env-file .env.docker.test -f docker-compose.test.yml up -d
```

## Stop

```powershell
docker compose --env-file .env.docker.test -f docker-compose.test.yml down
```

## Restart

```powershell
docker compose --env-file .env.docker.test -f docker-compose.test.yml restart
```

## Health Check

```powershell
docker compose --env-file .env.docker.test -f docker-compose.test.yml ps
```

The `postgres-test` service must report `healthy` before database validation begins.

## Troubleshooting

- If interpolation fails, ensure commands include `--env-file .env.docker.test`.
- If port 5433 is occupied, choose an unused local port and update both ignored env files.
- Inspect container diagnostics with `docker logs jamal-alkhair-postgres-test`; do not paste credentials into logs or reports.
- Never use this configuration with a production endpoint or real data.
