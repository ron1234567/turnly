# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Turnly is a marketplace for booking appointments ("turns") with any professional. Professionals publish services and working hours; clients search and book. The UI is in English and Hebrew (RTL). See README.md for the roadmap: Phase 1 (core booking) is done; Phases 2–4 (reminders, Stripe payments, Google/Outlook calendar sync) are next, and their tables (`Notification`, `PENDING_PAYMENT` + `holdExpiresAt`, `CalendarConnection`) already exist in the schema.

## Commands

Node.js lives in `C:\Program Files\nodejs`. A shell started before Node was installed may not have it on PATH; prefix commands with `$env:Path = "C:\Program Files\nodejs;" + $env:Path;` (PowerShell) if `node`/`npm` aren't found.

```bash
npm run dev                 # dev server on http://localhost:3000 (also: .claude/launch.json "web")
npm run lint                # eslint
npm run typecheck           # next typegen && tsc --noEmit (typegen creates PageProps/LayoutProps types)
npm test                    # vitest: unit + DB integration tests
npx vitest run src/lib/scheduling/slots.test.ts            # one file
npx vitest run -t "handles the daylight-saving change"     # one test by name
npm run test:e2e            # playwright (first time: npx playwright install chromium)
npx playwright test -g "Hebrew"                            # one e2e test
npx prisma migrate dev --name <name>   # after editing prisma/schema.prisma
npm run db:seed             # WIPES and re-seeds the dev DB (demo logins in prisma/seed.ts, password demo1234)
npx prisma generate         # regenerate the client (also runs on npm install via postinstall)
```

Test databases are isolated from `prisma/dev.db`:
- Vitest sets `DATABASE_URL=file:./prisma/test.db`; `tests/setup-test-db.ts` deletes it and runs `prisma migrate deploy` before each run. Files run serially (`fileParallelism: false`) because they share that DB.
- Playwright's web server (`tests/e2e/start-server.mjs`) recreates `prisma/e2e.db`, seeds it, runs `next build` and serves on port 3100. Next 16 holds a lockfile per project, so you can't run a second `next dev` alongside the dev server — that's why e2e uses a production build.

## Framework versions — read before writing code

- **Next.js 16.4** (see AGENTS.md): APIs differ from older versions. Version-matched docs are in `node_modules/next/dist/docs/`. Notable here: `src/proxy.ts` replaces middleware; `params`/`searchParams`/`cookies()` are async; pages use the global `PageProps<"/[locale]/...">` / `LayoutProps` types; `cacheComponents` is deliberately **off** (pages are dynamic by default; don't add `"use cache"` without enabling and adopting that model).
- **Prisma 7**: config is in `prisma.config.ts` (datasource URL, seed command), not the schema. The client is generated into `src/generated/prisma` (gitignored) and imported from `@/generated/prisma/client`. It needs a driver adapter: `src/lib/db.ts` uses `@prisma/adapter-libsql` (better-sqlite3 needs a C++ toolchain this Windows machine lacks). SQLite doesn't enforce enums.
- npm runs install scripts only for packages listed under `allowScripts` in package.json; approve new ones with `npm install-scripts approve <pkg>`.

## Architecture

### Routing and i18n
Every page lives under `src/app/[locale]/` and `[locale]/layout.tsx` is the root layout (sets `lang`/`dir`). `src/proxy.ts` redirects locale-less paths using the `NEXT_LOCALE` cookie or Accept-Language. `[locale]/[...rest]` makes unknown paths render the localized not-found page.

Strings are TypeScript dictionaries: `src/i18n/dictionaries/en.ts` defines the `Dictionary` type and `he.ts` must match its shape. Placeholders like `{name}` are filled with `format()` from `src/i18n/config.ts`.

How to get the locale depends on where the code runs:
- **Server Components**: `getI18n()` / `getLocale()` from `src/i18n/server.ts`. These read `next/root-params`, which only works in Server Components.
- **Server Actions**: root params aren't available. Every form posts a hidden `locale` input, which `localeFrom(formData)` (in `i18n/config.ts`) validates. Action files import `getDictionary` from `@/i18n/dictionaries`, never from `@/i18n/server`.
- **Client Components** get the dictionary slices they need as props from the server parent.

### Auth
`src/lib/auth/session.ts` keeps a jose-signed JWT holding only `userId` in an httpOnly cookie (`SESSION_SECRET` in `.env`). `src/lib/auth/dal.ts` is the only place that turns the cookie into a user:
- `getCurrentUser()` is React-`cache`d per request.
- `requireUser`, `requireAccount` (any non-admin account), `requirePro` (sends accounts without a professional profile to onboarding) and `requireAdmin` guard pages.

One login has two sides. Every account has a **client side**: book, then manage bookings at `/account/bookings`. An account can also have a **professional side**, which is having a `ProfessionalProfile`.
- Any client can add the professional side later via `/pro/onboarding` ("Become a professional"). Creating the profile also sets `role` to `PRO`, in the same transaction.
- Accounts that have both sides get a two-button switch in the header (`src/components/mode-switch.tsx`): "My bookings" | "Client bookings" (Hebrew: "תורים שלי" | "תורי לקוחות"). The active side follows the URL: anything under `/pro` is the professional side.
- `ADMIN` is the only role that gates access by itself; admins get no professional side.
- Booking rights come from the relationship to the booking (`clientId` vs. the professional's `userId`), never from `role`.
- A pro can't book their own services: `createBooking` throws `FORBIDDEN`, and the pro's own public and booking pages show a notice instead of booking controls.

The two sides can be removed separately (`src/lib/account.ts`, tested in `account.test.ts`). Both actions require the password and an "I understand" box, and both cancel only *upcoming* bookings (then email the other side).
- **Closing the professional profile** (pro Settings) sets `ProfessionalProfile.closedAt`, unpublishes it and sets `role` back to `CLIENT`. The account and its client side stay.
  - `getCurrentUser()` reports a closed profile as `professional: null`.
  - Onboarding reopens a closed profile (as a draft, keeping its services and hours) instead of creating a new one.
  - Invariant: a closed profile is never published. The admin publish toggle skips closed profiles, and public queries also filter `closedAt: null`.
- **Deleting the account** (`/account/settings`) never deletes rows, because cascades would wipe the other side's booking history. Instead it:
  - sets `User.deletedAt` and anonymizes the user: the email becomes `deleted-<id>@deleted.invalid` (freeing the real one), the name becomes "Deleted user", the phone is cleared and the password is made unusable;
  - clears the notes on that user's bookings as a client;
  - closes the professional profile and renames its slug to `deleted-<id>`.

  A deleted user's session is rejected by `getCurrentUser()`.
- **History**: every close, reopen and delete appends an `AccountEvent` row in the same transaction. The row holds a JSON snapshot of the data *before* the change (the original email, name, phone, profile and booking notes for a deletion; never `passwordHash`) plus the ids of the bookings it cancelled.
  - The table is internal: no page or action reads it, and `userId` is intentionally not a foreign key.
  - Any new lifecycle change should go through `src/lib/account.ts` so it gets recorded too. `notifyBookingCancelled` never emails deleted accounts. The pro dashboard shows the localized `t.common.deletedUser` instead of the stored name. Admin accounts can't be deleted from the app.

Server actions in `src/app/actions/*` re-check the user and ownership themselves. They never trust ids from the form without scoping by the user's professional id, e.g. `updateMany({ where: { id, professionalId } })`.

### Scheduling core (`src/lib/scheduling`)
- **`slots.ts`** is pure and unit-tested. `computeSlots()` does the following:
  1. Expands weekly `AvailabilityRule`s and per-date `AvailabilityException`s into windows in the pro's IANA timezone (DST-safe via Luxon `set`, not minute arithmetic).
  2. Steps through each window every 15 minutes.
  3. Drops any slot whose `[start, start + duration + buffer)` overlaps busy intervals.
  4. Applies the pro's minimum notice and booking window.
- **`book.ts`** is the DB layer:
  - `getAvailableSlots`.
  - `createBooking`: inside `db.$transaction`, it recomputes that day's slots and requires the requested ISO start to be one of them. This is the double-booking guard, so all booking writes must go through it. It also handles reschedule by cancelling the old booking in the same transaction.
  - `cancelBooking`: the client is limited by `cancellationPolicyHours`; the pro and admin are not.
  - `setBookingOutcome`.
  - Failures throw `BookingError` with a code; the codes map to `t.booking.errors[code]`.

Data conventions (also commented in `prisma/schema.prisma`):
- Instants are stored in UTC and displayed in the **professional's** timezone (see `src/lib/format.ts`).
- `weekday` is ISO: 1 = Monday … 7 = Sunday.
- Times of day are minutes since local midnight, and `endMinute` may be 1440. The hours editor sends `"00:00"` as an end time to mean 1440.
- Exception dates are local `yyyy-MM-dd` strings.
- `Booking.bufferMin` snapshots the service's buffer at booking time.
- Statuses that occupy time:
  - `CONFIRMED`, `COMPLETED` and `NO_SHOW` always block.
  - `PENDING_PAYMENT` blocks only while `holdExpiresAt` is in the future.
- Phase 1 creates bookings directly as `CONFIRMED`.

### Notifications
`src/lib/notify/booking.ts` builds localized emails in each recipient's `locale` and logs every send as a `Notification` row. Failures are recorded on the row and never fail the request. `email.ts` posts to Resend when `RESEND_API_KEY` is set; otherwise it prints to the dev-server console.

### UI
`src/components/ui.tsx` holds the small design system: `Button`, `Field`, `Card` and others. Colors are CSS tokens defined in `src/app/globals.css` (light and dark) and exposed to Tailwind as `brand`, `ink`, `muted`, `line` and so on.

RTL rules:
- Use logical utilities (`ms-`, `pe-`, `text-start`, `rtl:rotate-180` for arrows).
- Put `dir="ltr"` on times, emails, phone numbers and slugs.

`Field` deliberately keeps hint and error text outside the `<label>` so they don't become part of the control's accessible name. The Playwright tests rely on this via `getByLabel(..., { exact: true })`.

## Deployment (Vercel + Turso)

Vercel project `ron3-3c30/turnly`; production URL https://turnly-rho.vercel.app. Deploy from the CLI with `vercel deploy` (preview) or `vercel deploy --prod`. The GitHub repo isn't connected, so pushes don't auto-deploy.
- **Database**: Turso (libSQL), provisioned through the Vercel Marketplace as `turnly-db`; one database for both preview and production. The integration sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
  - Deployments have **no** `DATABASE_URL`, so `databaseConfig()` in `src/lib/db.ts` falls back to the Turso variables.
  - Locally, `DATABASE_URL` (the SQLite file) always wins, so local runs never touch Turso unless you set it on purpose.
- **Env vars on Vercel**: `TURSO_*`, `SESSION_SECRET` (separate random values for production and preview) and `APP_URL` (production).
- **`.vercelignore`** keeps `.env*` and local `*.db` files out of uploads. A local `.env` would otherwise set `DATABASE_URL` on Vercel and break the database connection.
- **Schema changes reach Turso through `scripts/migrate-turso.mts`, not Prisma.** The Prisma CLI can't migrate a `libsql://` URL. The script applies each `prisma/migrations/*` folder once, in order, tracked in `_turso_migrations`. Run it before deploying code that needs the new schema:
  ```powershell
  vercel env pull .env.turso --environment=production --yes   # git-ignored; contains secrets
  # load TURSO_DATABASE_URL / TURSO_AUTH_TOKEN from .env.turso into the shell env, then:
  npx tsx scripts/migrate-turso.mts
  ```
- **Seeding Turso**: only `npx tsx prisma/seed.ts --categories-only`, with `DATABASE_URL` set to the Turso URL for that command. The full demo seed wipes data and refuses to run against anything but a `file:` URL.

## Gotchas
- Don't edit source files with PowerShell `Get-Content`/`Set-Content`. They use the ANSI codepage and add a BOM, which corrupts the Hebrew strings (this already happened once in a test file). Use the editor tools, or Node's `fs` with `utf8`.
- `.env` must stay BOM-free, or dotenv misreads the first key.
- After `prisma migrate dev` + `prisma generate`, **restart the dev server**. `src/lib/db.ts` caches the Prisma client on `globalThis` across hot reloads, so a running dev server keeps the old client and throws `PrismaClientValidationError` on new fields.
- `Intl.supportedValuesOf("timeZone")` returns CLDR names (e.g. `Asia/Calcutta`). Timezone validation therefore uses `Intl.DateTimeFormat` instead of membership in that list.
