# CLAUDE.md

Guidance for Claude Code in this repo. Plan, decisions and phase status: [docs/PLAN.md](docs/PLAN.md).
Setup and scripts for humans: [README.md](README.md).

## Working agreements

- **Keep project knowledge in this repo**, not in Claude's local memory: the owner works from
  several devices and continues by cloning. Update `docs/PLAN.md` (decisions, status) and this
  file (how to work here) as things change.
- **Conventional Commits** (`type(scope): summary`) and **SemVer**. Bump `package.json` and tag
  `vX.Y.Z` only when releasing. While below 1.0.0: `feat` → minor, `fix` → patch.
- Commit only when asked. Push and release tags only when the owner confirms.
- Build phases one at a time. Don't start the next phase without being asked.

## Environment

- Needs **Node ≥ 22.17** (`.nvmrc`). npm scripts stop with a clear error on older Node.
- On the owner's Windows PC the system Node is 16, and Node 22 comes from **fnm**. In a
  PowerShell tool call, prefix commands with:

  ```powershell
  [Console]::OutputEncoding = [Text.Encoding]::UTF8; $env:Path = [Environment]::GetEnvironmentVariable('Path','User') + ';' + [Environment]::GetEnvironmentVariable('Path','Machine'); fnm env --shell powershell | Out-String | Invoke-Expression; fnm use 22 | Out-Null;
  ```

  The UTF-8 line matters because the user profile path has non-ASCII characters and
  PowerShell 5.1 would garble fnm's output.
- On the owner's **Linux** PC there is no system Node: fnm lives in `~/.local/share/fnm`
  (installed 2026-12-06 without shell setup). Prefix commands with
  `export PATH="$HOME/.local/share/fnm:$PATH" && eval "$(fnm env)" && fnm use >/dev/null &&`.
  No Edge/Chrome there: run the smoke test with `BROWSER_PATH=/opt/brave.com/brave/brave`.
- Don't leave a shell `cd`'d inside `build/`: Windows locks the folder and the next build fails
  with EBUSY.
- Git on the Windows PC is old (2.17): no `git stash push <path>`, no `git init -b`.
- Commit message files: write them **without a BOM**. PowerShell 5.1 `Set-Content -Encoding
  UTF8` adds one, which ends up at the start of the subject and breaks the Conventional
  Commit parsing for CHANGELOG.md. Use the Write tool, `-Encoding ASCII`, or
  `[IO.File]::WriteAllText(path, text, (New-Object Text.UTF8Encoding $false))`.
- **Never edit files with `Get-Content`/`Set-Content` in PowerShell 5.1:** `Get-Content`
  reads UTF-8 without BOM as Windows-1252 and `Set-Content -Encoding UTF8` writes a BOM, so a
  round trip garbles every non-ASCII character (happened to docs/PLAN.md in v0.9.0). Use the
  Edit/Write tools, or `[IO.File]::ReadAllText/WriteAllText` with
  `New-Object Text.UTF8Encoding $false`.
- `npm i <package>` removes the generated `node_modules/$app` (tsconfig/types from
  `svelte-kit sync`), and then Vitest fails with "Failed to load tsconfig '$app/tsconfig'".
  `npm test` runs `svelte-kit sync` first; otherwise run `npx svelte-kit sync`.

## Stack gotchas (SvelteKit 3 / Svelte 5)

- No `svelte.config.js`. Kit options go into `vite.config.ts` via
  `withPwa(kitOptions, pwaOptions)` from `@vite-pwa/sveltekit` v2.
- `$lib` is removed. Use subpath imports `#lib/...` **with the `.js` extension** for TS
  modules (`#lib/db/sightings.js`) and `.svelte` for components. Inside `src/lib` use
  relative imports.
- `tsconfig.json` extends `$app/tsconfig`.
- Every route is prerendered with `ssr = false`, so there are no dynamic routes. Use query
  params instead (e.g. `/sighting?id=…`) and add new param names to
  `generateSW.ignoreURLParametersMatching` in `vite.config.ts`.
- **Never write Svelte `$state` objects to IndexedDB directly.** They are Proxies and Dexie
  fails with DataCloneError. Copy them to plain objects (see `plainLocation` in
  `src/lib/db/sightings.ts`) or use `$state.raw`.
- **Navigation:** never `goto()` directly. Links are routed through `src/lib/nav.ts`
  (intercepted in the layout); in code use `navigate(url)` or `back(fallback)`. The back
  stack is Home → screen → detail, with each screen at most once (docs/PLAN.md, "Fixes
  after v0.7.0").
- **Dialogs:** modal `<dialog>` + `onclick={closeOnBackdrop}` (`src/lib/dialog.ts`), except
  where a choice is required (sign-in conflict).
- **OpenStreetMap:** address lookups (Nominatim) at most 1/s and saved on the sighting
  (`src/lib/geo/place.ts`); map tiles only shown, never precached. Tests must not hit
  these servers: smoke.mjs answers both hosts through CDP `Fetch`.
- **Plate scanner** (docs/PLAN.md, "Scanner MVP"): model + WASM are never precached; they
  download on first use into Cache Storage, and the worker gets the WASM as `wasmBinary`.
  Keep `.onnx`/`.wasm` out of the precache. `scannerFiles` drops Vite's own copy of the
  WASM (onnxruntime references it via `new URL(…, import.meta.url)`): check `build/` has
  exactly one `.wasm` after touching it. A new onnxruntime-web version changes the file
  name (`scanner/ort-<version>.wasm`), so users download it again. The camera needs a secure
  context (not `http://<LAN IP>`). Smoke and e2e fake the camera with a canvas stream that
  draws a plate inside the aim frame.
- **Scanner statistics** are anonymous: never add the plate, region, location, a timestamp
  finer than the day, or any ID to `ScanEvent` / `public.scan_events` (pgTAP guards the
  table). Sent with the publishable key only, never the user's session.
- TS narrows arrays through inferred type predicates (`arr.every(x => x === null)` makes
  `arr` a `null[]`). Use `some` or a separate variable.

## Sync and database (Supabase, phase 7)

Design and reasons: `docs/PLAN.md`, "Sync — phase 7". Practical rules:

- **The database lives in `supabase/`** (migrations, config, email template, pgTAP tests).
  Change the schema only with a **new migration file**; never edit an applied one. Every
  change gets tests in `supabase/tests/database/` and keeps `npm run db:lint` clean.
- Local stack needs **Docker Desktop running**. `npm run db:start` / `db:stop` / `db:reset`
  / `db:test` / `db:lint` use the CLI pinned in package.json (`npx supabase …`).
- `npm run sync:e2e` builds the app against the local stack and runs the multi-device test
  (codes come from Mailpit). `SKIP_BUILD=1` reuses the last build. After `db:stop` the stack
  restarts from a backup, so tests must not assume an empty database.
- For manual testing against the local stack, put `PUBLIC_SUPABASE_URL` and
  `PUBLIC_SUPABASE_KEY` (publishable key from `npx supabase status`) into `.env.local`
  (gitignored). Without them the account section is hidden.
- CLI 3 gotchas: `supabase db push` targets the **local** database unless `--remote`;
  hosted changes need `--yes`; `config push` writes every setting `config.toml` declares
  (that's why `[db.pooler]` and the storage add-on sections were removed).
- SMTP stays `enabled = false` in `config.toml`; only release.yml turns it on before
  `config push`. Secrets are only in GitHub Actions secrets, never in files or chats.
- Local rows: `userId` null = not in an account; `dirty` = not pushed. Any local edit must
  use `nextUpdatedAt` (in `db/sightings.ts`) so it wins last-write-wins sync.
- Supabase allows one sign-in code per address per 60 s.
- Changing the `Sighting` shape? Also update the export format in `src/lib/backup.ts`
  (bump `BACKUP_FORMAT` only if older app versions couldn't read the new files) and keep
  importing older files working (tests in `backup.test.ts`).

## Region data: checklist for new or changed countries

Collections may contain **only codes that were actually issued and can still be seen on
cars today** (rule since 2026-11-14). The first SK list had 19 codes that were only
*reserved* in the decree and never issued (BD, KC, TA, ZI, …); English Wikipedia listed them
like normal codes. For every country added or changed in `src/lib/data/`:

1. **Issued, not just reserved.** Check each secondary/reserve code. Lists in decrees and
   on wikis often include reserved codes; national-language Wikipedia lists mark them
   differently (e.g. in parentheses). Look for evidence that each extra code really went
   into use (news about the switch, a date).
2. **Still on the road.** Are plates of that system still valid (no mandatory replacement)?
   Drop codes of systems whose plates expired. Note very rare but valid codes in the file
   header.
3. **Never-used and non-regional codes out:** codes allocated but never issued, government,
   diplomatic and military series.
4. **At least two sources, preferably one in the country's language.** Cite them with the
   check date in the data file's header, along with what was left out and why.
5. **Plausibility check:** compare the count with the number of districts/regions (shared
   codes, cities split into several districts) and write it in the header.
6. **Tests:** `src/lib/data/data.test.ts` pins the size and includes known traps (e.g. "no
   reserved codes", "only Bratislava has several codes").
7. **Existing user data:** if codes are removed or renamed, add a Dexie schema version whose
   upgrade re-detects affected sightings (see v3 and `reassignUnknownRegion` in
   `src/lib/db/db.ts`), and update the counts in `scripts/smoke.mjs`.
8. Record the facts and sources in `docs/PLAN.md` ("Facts about the plate systems").
9. **Map:** add the country's boundaries to `scripts/build-maps.mjs` (check the licence per
   dataset on geoBoundaries; prefer CC BY / public domain, check the names aren't garbled),
   add name aliases in `src/lib/geo/maps/index.ts` where areas share codes, and run the
   maps test (every area has codes, every code has an area; codes that really have no area,
   e.g. Austria's black-plate state codes, are declared via `isUnmappedCode`). Share-alike
   map data (CC BY-SA) is acceptable: note that the generated file carries that licence.
10. **Wiring for a new country** (Austria was the first, see its commit):
    `CountryCode` and `CollectionId` in `src/lib/data/types.ts`; the collection in
    `src/lib/collections.ts` (`bandCode` = international code in the EU band, e.g. "A",
    `plateStyle`, flag); detection in `src/lib/plates/detect.ts` with tests for its formats
    **and its overlaps with other countries**; `collection.<id>` and `format.<format>` texts
    (sk + en + de); the country in `scripts/countries.mjs` (ISO numeric code), then run
    `build-borders.mjs` (+ a `countryAt` test) and `build-continents.mjs` (Home map);
    `LOCAL_LANGUAGE` in `src/lib/geo/place.ts`; facts and map licence in docs/PLAN.md and
    README.md. One commit per country.

## Checks before committing

```sh
npm run check   # svelte-check, must be 0 errors / 0 warnings
npm test        # Vitest unit tests
npm run smoke   # builds, then drives the app in headless Edge/Chrome (scripts/smoke.mjs)
# after touching supabase/ or src/lib/sync/ (needs Docker + npm run db:start):
npm run db:test && npm run db:lint && npm run sync:e2e
```

For a readable stack trace from the smoke test, run `MODE=dev node scripts/smoke.mjs`
against the dev server. Screenshots land in `.smoke/`; look at them after UI changes.
CI runs the smoke test with `BASE_PATH=/SPZky` (GitHub Pages sub-path). Run it that way too
after touching links, paths, the manifest or the service worker (PowerShell:
`$env:BASE_PATH='/SPZky'; npm run smoke`).

## Deployment and releases

- GitHub Pages at `https://matuspilnan.github.io/SPZky/`. Workflows live in
  `.github/workflows/` at the repo root: `ci.yml` (push/PR to `main`, also reused by
  release; jobs: check/test/smoke and database/sync) and `release.yml` (tags `v*.*.*`:
  verify tag = `package.json` version, CI, migrate Supabase, build with the public Supabase
  values, deploy, GitHub Release). Secret/variable names: `docs/PLAN.md`, "GitHub
  configuration".
- The base path comes from `BASE_PATH` (CI: `/${{ github.event.repository.name }}`). Never
  hardcode `/` or `/SPZky` in app code: use `resolve()` for links, `%sveltekit.assets%` /
  relative paths for assets, `page.route.id` (not `page.url.pathname`) for route checks.
- Release: `npm run release -- <patch|minor|major>` then `git push --follow-tags`, only after
  the owner confirms the release. The npm `version` hook adds the `CHANGELOG.md` entry to the
  release commit, and the GitHub Release text is that section. Keep commit subjects clean
  Conventional Commits, because they become the changelog lines.
- Action versions in the workflows were current majors on 2026-11-13 (checkout/setup-node/
  upload-artifact v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5). Check
  their `action.yml` before changing inputs.

## Code map

```
src/lib/data/         region lists (sk, cz, cz-vintage, at, pl, pl-vintage, de, ua, fr, bg, ro, si, rs, gr, xk, ch, hr, me, mk, ie, by, al, md, it, es, tr, gb; no-region = countries
                      without regional codes, one code per country, country: null) with sources;
                      de.generated.ts / rs.generated.ts are GENERATED by scripts/import-de-codes.mjs
                      / import-rs-codes.mjs; types.ts (CountryCode, Region.area/areas/rare, plateStyle)
src/lib/collections.ts collection registry, nationwide types per country, highlightOf, countryOf
src/lib/plates/       normalizePlate (keeps Ä Ö Ü Č Ć Š Ž Đ, maps Cyrillic/Greek look-alikes), foldPlate, detectPlate (region + nationwide candidates), orderByCountry
src/lib/geo/          countryAt (offline point-in-polygon); borders.ts is GENERATED
src/lib/geo/maps/     region maps (GENERATED *.ts incl. projection), loadMap, codesOfArea,
                      areaStatus, project.ts (lat/lng → map point)
src/lib/geo/place.ts  address lookup (Nominatim) + background resolver; accuracy.ts (coarse fix)
src/lib/nav.ts        back-stack navigation; dialog.ts (close on backdrop)
src/lib/db/           Dexie schema (v2 plateType, v3 data fix, v4 meta + userId index),
                      sighting repository (soft delete, sync fields, nextUpdatedAt)
src/lib/sync/         rows (pure rules), engine (push/pull/sign-in check/sign-out), remote
                      (Supabase), account.svelte (auth + state + triggers), fake-remote (tests)
src/lib/progress.ts   region/nationwide counts, collectionProgress, regionStats (computed, never stored)
src/lib/home.ts       Home: collection order (recent/progress/alpha), bonus summary, full-card count
src/lib/backup.ts     JSON export/import (format 1: parse + validate, preview, add/replace)
src/lib/files.ts      saveTextFile: share sheet in installed apps, download otherwise
src/lib/changelog.ts  CHANGELOG.md → changelog.json (built by vite.config.ts, not precached),
                      "What's new" in the update dialog
src/lib/i18n/         typed sk/en messages (messages.ts) + de (messages.de.ts, same keys), plural-aware
                      formatter, reactive locale with "System default" (locale.ts: systemLocale)
src/lib/*.svelte.ts   prefs (localStorage), location tracker, toasts
src/lib/scanner/      plate scanner (phase 11): models (SCANNER_MODEL_ID), ocr.ts (pure: decode/vote),
                      live.ts (pure: lock rule, aim frame → video crop, country guess), ocr.worker.ts +
                      engine.ts (OCR off the main thread), assets.ts (download on first use, Cache
                      Storage), telemetry.ts (pure: anonymous events, queue) + report.ts (send);
                      UI: components/PlateScanner.svelte, opened from the Add screen.
                      Spike: runtime.ts + page /lab/scanner (dev only, models from npm run lab:models)
models/               the pinned OCR model + its config, models.json (hash, upstream state); served by
                      scannerFiles in vite.config.ts. Never swap the file by hand: npm run model:update
                      (models/README.md); model:check / model-check.yml watch upstream
src/lib/components/   PlateInput, PlateBadge, RegionGrid (filterable), CollectionTile (Home donut tile),
                      ContinentMaps (Home carousel of continent maps), NationwidePicker, TypeChip,
                      SightingList, ProgressBar, RegionMap, Switch, CollectionSwitch, Toasts,
                      UpdatePrompt, AccountSection (Settings), SignInConflict (layout),
                      DataSection + ExportButton (export/import), SyncButton (Home),
                      LocationMap (edit page: Leaflet street map / offline pin)
src/routes/           home (overview), country (?id=), add (plate + quick), history,
                      sighting (edit, ?id=), settings
supabase/             config.toml, migrations/, templates/, tests/database/ (pgTAP)
scripts/              check-node.cjs, smoke.mjs, sync-e2e.mjs, release-notes.mjs (+ test),
                      ocr-model-lib.mjs + check-ocr-models.mjs + update-ocr-model.mjs (+ ocr-model.test.mjs),
                      build-borders.mjs (regenerates src/lib/geo/borders.ts),
                      build-maps.mjs (regenerates src/lib/geo/maps/*; keep attribution/licence),
                      import-si-areas.mjs → data/si-municipality-areas.json (SI map grouping),
                      countries.mjs (supported countries in Natural Earth, shared by
                      build-borders.mjs and build-continents.mjs → geo/maps/continents.ts)
.github/workflows/    ci.yml, release.yml, model-check.yml (weekly OCR model upstream check → issue)
```
