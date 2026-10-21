# Turnly — book a turn with any professional

A marketplace where professionals (barbers, doctors, lawyers, tutors…) publish their services and working hours, and clients find them and book appointments online. English and Hebrew (right-to-left).

## Run it locally

Requires Node.js 20.9+ (24 LTS recommended).

```bash
npm install
npx prisma migrate dev     # creates prisma/dev.db
npm run db:seed            # demo categories, professionals and accounts
npm run dev                # http://localhost:3000
```

Copy `.env.example` to `.env` first if you don't have one, and set `SESSION_SECRET` (the file explains how to generate it). Emails are printed to the dev-server console until `RESEND_API_KEY` is set.

### Demo accounts

All seeded accounts use the password `demo1234` (see `prisma/seed.ts`):

| Email | Role |
| --- | --- |
| `client@demo.test` | Client with two upcoming bookings |
| `avi@demo.test` | Barber |
| `maya@demo.test` | Physiotherapist |
| `daniel@demo.test` | Math tutor |
| `noa@demo.test` | Lawyer |
| `admin@demo.test` | Admin (categories, publish/unpublish pros) |

`npm run db:seed` wipes and re-creates all data.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm test` | Unit + integration tests (Vitest, uses `prisma/test.db`) |
| `npm run test:e2e` | End-to-end tests (Playwright) against a production build on port 3100 with its own `prisma/e2e.db`. First run `npx playwright install chromium`. |
| `npm run typecheck` | Generate route types and run TypeScript |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Create/apply a migration after editing `prisma/schema.prisma` |

## How it's built

- **Next.js 16** (App Router, Turbopack) + TypeScript + Tailwind CSS v4.
- **Prisma 7** with SQLite via the libSQL driver for development. For production, switch the datasource to PostgreSQL (or point libSQL at Turso).
- **Auth**: email + password, bcrypt hashes, signed JWT session cookie (`src/lib/auth`). Every page and server action re-checks the user through `src/lib/auth/dal.ts`.
- **i18n**: `/en` and `/he` routes, dictionaries in `src/i18n/dictionaries`, `src/proxy.ts` redirects to the visitor's language. Layout uses logical CSS properties so RTL works everywhere.
- **Scheduling** (`src/lib/scheduling`):
  - `slots.ts` turns weekly hours + date exceptions into bookable start times in the professional's timezone (DST-safe), minus existing bookings and their buffers, minimum notice and booking window.
  - `book.ts` re-checks availability inside a database transaction when booking, so two clients can't take the same slot; also handles cancel (with the pro's cancellation policy), reschedule and completed/no-show.
- All times are stored in UTC and shown in the professional's timezone.

## Roadmap

- [x] **Phase 1 — Core booking**: accounts, pro onboarding, services, weekly hours & days off, search, booking / cancel / reschedule, client and pro dashboards, admin, EN/HE, email confirmations.
- [ ] **Phase 2 — Reminders**: 24h / 2h reminder emails and Twilio SMS from a cron route (the `Notification` table is already in place).
- [ ] **Phase 3 — Payments**: Stripe Checkout for full price or deposit, webhook confirms the booking, refunds on cancellation (`PENDING_PAYMENT` status and hold expiry are already modelled).
- [ ] **Phase 4 — Calendar sync**: Google Calendar and Outlook (Microsoft Graph) — push bookings as events, block busy times (`CalendarConnection` is modelled).
