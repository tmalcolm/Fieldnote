# Fieldnote

Fieldnote is a browser-based utility for batch-converting Bagpipe Music Writer `.bmw` and `.bww` scores into ABC notation.

## Run & Operate

- `pnpm --filter @workspace/bagpipe-abc-converter run dev` — run the converter
- `pnpm --filter @workspace/bagpipe-abc-converter run package:offline` — build the combined bundle and Windows/macOS packages (requires Go and zip)
- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

The converter does not use the API server or database.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/bagpipe-abc-converter/src/lib/conversion.ts` — browser-side batch handling, duplicate consolidation, and downloads
- `artifacts/bagpipe-abc-converter/public/converter/bww_abc/` — licensed BWW-to-ABC conversion engine source
- `artifacts/bagpipe-abc-converter/src/App.tsx` — converter interface

## Architecture decisions

- Keep selected conversion source files in the browser; they are not uploaded or persisted by conversion.
- The hosted app loads Pyodide from its CDN on first conversion; the downloadable offline bundle includes the runtime and loads it locally.
- The offline embedded server stores intentionally shared `.abc` scores in a `library/` folder beside `site/`. It lists and serves only regular `.abc` files from that folder; private-network devices can read without pairing, while add/remove requests are limited to loopback.
- Separate outputs download as a ZIP so the selected directory structure is preserved.
- Duplicate detection compares normalized music and meter/key, not filenames or tune metadata; the first matching score is kept.
- Conversion supports only `.bmw` and `.bww` to ABC. Reverse conversion and `.pio` are out of scope.
- `.bmw` and `.bww` Piobaireachd movements are translated to ABC grace sequences; T/c/L abbreviation marks are retained as below-note annotations.

## Product

Users can convert individual score files or entire directory trees, export either separate ABC tunes or one multi-tune ABC collection, and run duplicate consolidation before downloading.

## User preferences

- Keep `.pio` / PiobMaster files out of the conversion utility.

## Gotchas

- The hosted app needs an internet connection for the first Pyodide download; the offline bundle needs no internet or runtime prerequisite on the user's computer.
- Converter source is distributed under GPL-3.0-or-later, and its Piobaireachd token reference data is CC BY 4.0. See `artifacts/bagpipe-abc-converter/public/converter/NOTICE.txt`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
