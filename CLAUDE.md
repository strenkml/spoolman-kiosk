# spoolman-kiosk

Spoolman Kiosk is a hard fork of [SpoolmanSync](https://github.com/gibz104/SpoolmanSync) (MIT, based
on v2.3.4). It keeps Spoolman Kiosk's Home Assistant AMS assignment and adds kiosk features. The target
setup is a Surface running Linux next to the printers, with a keyboard and a USB NFC reader that types
tag UIDs like a keyboard. The fork does not track upstream; the `upstream` remote only exists to
cherry-pick fixes. Keep the README credit to upstream.

Branding: everything is named Spoolman Kiosk, including internal identifiers (`spoolman-kiosk.db`,
`spoolman_kiosk_*` webhook/secret/automation IDs, the `X-Spoolman-Kiosk-Token` header). Only the Home
Assistant OAuth client ID `http://spoolmansync` (Prisma default and migration) and historical CHANGELOG
entries keep the upstream name. There is no migration from an upstream SpoolmanSync install.

## Layout

All code is in `app/`, a Next.js 16 + React 19 + TypeScript app with Prisma 7 (SQLite) and vitest.

- `app/src/app/kiosk/page.tsx`: kiosk scan screen. Resolves a scanned code, then routes to `/scan/spool/{id}` (the AMS slot picker).
- `app/src/components/kiosk-register-spool.tsx`: the New spool form for unregistered tags.
- `app/src/lib/register-spool.ts`: registration logic with injected deps (create spool from a copied spool or a SpoolmanDB filament, link the tag, roll back on failure).
- `app/src/lib/api/spoolman.ts`: `SpoolmanClient`, the only code that talks to Spoolman.
- `app/src/lib/scan-codes.ts`, `scan-resolve.ts`: what a scanned code means (`normalizeTagUid` is the UID format Spoolman stores).
- `app/src/app/api/`: route handlers. Read Spoolman's URL from `prisma.spoolmanConnection`.
- `homeassistant/`, `spoolman-kiosk-addon/`, `unraid/`, `docs/`: inherited from upstream.

## Commands (run in `app/`)

- `npm ci`
- `DATABASE_URL=file:/path/dev.db npx prisma generate`. It needs some `DATABASE_URL` and writes `src/generated/prisma`. Without it `tsc` fails on `@/generated/prisma/client`.
- `npx tsc --noEmit`, `npm test`, `npm run lint`
- Dev server: `DATABASE_URL=file:/path/dev.db npx prisma migrate deploy`, insert a row into `SpoolmanConnection` (`id`, `url`, `createdAt`, `updatedAt`), then `DATABASE_URL=... npx next dev -p 3911`.
- `next dev` writes `app/AGENTS.md`. Delete it, do not commit it.

`npm run lint` reports 23 problems on the untouched fork (mostly `react-hooks/set-state-in-effect`). Check that your files add none.

## Spoolman

Needs Spoolman 0.27+ for tag linking by UID (`POST /spool/{id}/tag`). To test against a real one:
`docker run -d -p 127.0.0.1:7912:8000 ghcr.io/donkie/spoolman:latest`. Running `../Spoolman` from source needs a built `client_v2`, so use the image. Spoolman's API is in `../Spoolman/spoolman/api/v1/`.

## Conventions

- Git: commit on `master`, which tracks `origin` (`strenkml/spoolman-kiosk`). No Claude attribution lines in commits or PRs.
- Keep logic out of components and routes. Put it in `src/lib` with dependency injection and a `*.test.ts` beside it, as `register-spool.ts` does.
- Kiosk UI is touch-first: large targets, `clamp()` sizing, no hover-only affordances. The scan input must keep focus (see `focusScanInput` in the kiosk page).
