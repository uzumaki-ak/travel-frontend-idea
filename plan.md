# Kajaawa backend plan

This file tracks the backend work: what is being built, which files were added or changed, and how.
Update it with every backend change.

**Rule:** Claude never pushes to GitHub. The owner pushes by hand. Reading the repo is fine.

---

## 1. In development now

| Feature | Status | Notes |
|---|---|---|
| Project analysis and folder plan | Done (3 Dec 2026) | No app code changed |
| Feature folders: `components/` + `server/` | Done (3 Dec 2026) | Files moved; no feature behaviour changed |
| Phase 2: save enquiries | Enquiry form done | It saves to MongoDB. Next: cab form |
| Phase 1: backend foundation | In progress | MongoDB connection, error handling and health route done. Left: logger, indexes, tests, CI |

---

## 2. Where the project stands (3 Dec 2026)

**Checks:** type check, lint and production build all pass. There are no automated tests.

### What works

- Public pages: home, tours (93), cab pages (14), old-site pages (79), and the Meghalaya destination, experiences and taxi package pages.
- Old WordPress links and photos redirect to their new addresses (`src/proxy.ts`).
- Cab search calculates fares on the server.
- `POST /api/enquiry/` and `POST /api/cab-enquiry/` check the input, limit spam, and forward it to WordPress, **if** `ENQUIRY_CF7_ORIGIN` is set. Without it they return "not connected".

### What is missing

| Area | Today |
|---|---|
| Database | None. All content is JSON in `src/content/`. |
| Enquiries | Emailed through WordPress only. Nothing is saved. |
| Cab booking | "Pay Now" checks the form in the browser, then says to call or WhatsApp. No request reaches the server. |
| Taxi package booking | Same. The "customize" form opens WhatsApp. |
| Experience booking | Price is worked out in the browser, then sent as an ordinary enquiry. |
| Payments | None. |
| Cab stock | `available()` ignores the date, so a cab never sells out because of bookings. |
| Admin and login | None. |
| Sample data | Destinations, experiences, taxi packages and cab fares need real values before launch. |

### Problems to handle

1. **Enquiries depend on WordPress.** If the old site is turned off, the forms stop working.
2. **`src/proxy.ts` reads page names from JSON at build time.** A page added in the admin would return 404 until this changes. Attractions are also hardcoded to Meghalaya.
3. **Spam limits and duplicate checks live in memory.** A restart clears them, and two identical requests at the same moment can both be sent.
4. **Tours are old-site copies.** Prices are text, so tours cannot be booked until they have number prices.
5. No `error.tsx`, `.env.example`, tests, CI or security headers. `.gitignore` also ignores `.env.example`; add `!.env.example`.
6. `README.md` is out of date (for example, it says Lenis is used).

### Good parts to keep

- Pages read data through `src/content/*` functions, so most pages will not change when a database replaces the JSON.
- Each feature already keeps its server code in `features/<name>/server/`.
- Forms share one zod schema between browser and server.
- Fares come from server data, which the future booking API can reuse.

---

## 3. Target folder structure

One Next.js app holds both frontend and backend. A separate Express server would add a second deploy and a second copy of the types, with no clear benefit yet.

`NEW` = to be added. Everything else exists.

```text
Kajaawa/
├─ plan.md
├─ .env.example                     NEW  variable names only, no secrets
├─ .github/workflows/ci.yml         NEW  type check, lint, test, build
├─ scripts/db/                      NEW  create indexes, database changes
├─ tests/                           NEW  unit/, integration/, e2e/
├─ scripts/
│  ├─ sync-*.mjs                         copy content from WordPress
│  └─ seed/                         NEW  load JSON into the database
└─ src/
   ├─ proxy.ts                           redirects and 404s
   ├─ app/                               routes only, no business logic
   │  ├─ (existing public pages)         stay where they are
   │  ├─ admin/                     NEW  login, bookings, enquiries, content
   │  └─ api/
   │     ├─ enquiry/
   │     ├─ cab-enquiry/
   │     ├─ bookings/               NEW  create a booking
   │     ├─ payments/webhook/       NEW  payment provider calls this
   │     ├─ auth/                   NEW
   │     ├─ cron/                   NEW  release unpaid holds, retry emails
   │     └─ health/                 NEW
   ├─ features/
   │  ├─ enquiry/
   │  │  ├─ components/                  UI
   │  │  ├─ enquiry.schema.ts            shared by browser and server
   │  │  └─ server/
   │  │     ├─ enquiry.service.ts        business logic
   │  │     └─ enquiry.model.ts           database schema
   │  ├─ cab-booking/
   │  │  └─ server/                 NEW  create booking, stock, repo
   │  ├─ experiences/
   │  │  └─ server/                 NEW
   │  ├─ bookings/                  NEW  shared booking states and records
   │  ├─ payments/                  NEW
   │  ├─ notifications/             NEW  email, WhatsApp
   │  └─ admin/                     NEW  admin screens and actions
   ├─ content/                           data access for pages (JSON now, database later)
   ├─ server/                       NEW  shared backend tools, server-only
   │  ├─ db/                             MongoDB connection (server only)
   │  ├─ auth/                           sessions, roles
   │  ├─ http/                           errors, request checks
   │  ├─ integrations/                   payment, email, storage, WordPress
   │  ├─ rate-limit.ts
   │  └─ logger.ts
   ├─ config/                            env variables (checked with zod)
   ├─ ui/
   └─ motion/
```

### Feature folder layout

```text
features/tours/
├─ components/              UI
├─ server/                  runs only on the server
│  ├─ tours.model.ts        Mongoose database schema
│  └─ tours.service.ts      business logic and database calls
├─ tours.schema.ts          zod checks, shared by browser and server
└─ tours.types.ts           types
```

Add each file when the feature needs it. An empty `components/` or `server/` holds a `.gitkeep` so git keeps the folder; delete it once a real file is there.

### Rules

- **Request path:** `app/api route → feature schema → service → database`.
- Only `*.service.ts` files and `src/content/` providers query the database.
- Only `src/config/` reads `process.env`.
- Everything in a `server` folder imports `server-only`.
- The server recalculates every price. It never trusts a price from the browser.
- Store money as whole paise and times in UTC; show times in India time.
- Admin access is checked inside each action and query, not only in `proxy.ts`.
- `cacheComponents` is on. Cached content uses `"use cache"` + `cacheTag`; admin saves refresh that tag. Session reads stay out of the shared cache. Read `node_modules/next/dist/docs/` first.

---

## 4. Build order

| Phase | Work | Done when |
|---|---|---|
| 1. Foundation | MongoDB connection, indexes, env checks, errors, logger, health route, CI | App connects to the database and tests run |
| 2. Enquiries | Save every enquiry, then send the email; keep WordPress as an optional sender; shared rate limit | An enquiry survives a failed email |
| 3. Admin login | Login, roles, enquiry list | Staff can see and update enquiries |
| 4. Cab bookings | Booking API, stock per date, 15-minute hold, server fares | Two people cannot take the last cab |
| 5. Payments | Order, signed webhook, part/full payment, refunds | Only a verified payment confirms a booking |
| 6. Packages and experiences | Reuse booking and payment code | Both can be booked online |
| 7. Content admin | Move JSON to the database, image uploads, fix proxy page names | New pages appear without a rebuild |
| 8. Launch | Real data, security headers, backups, monitoring, load test | Launch checklist passes |

Booking states: `pending_payment → confirmed → completed`, or `expired` / `cancelled`. Payments and refunds have their own records and states.

First collections: `enquiries`, `outbox`, `admin_users`, `sessions`, `customers`, `vehicles`, `routes`, `fares`, `service_areas`, `bookings`, `cab_holds`, `payments`, `refunds`, `audit_log`.

---

## 5. Decisions needed

MongoDB is decided and connected. The other rows are suggestions.

| Choice | Suggested | Why |
|---|---|---|
| Database | **MongoDB (decided)** | Owner's own database with new test data. Client's keys are not used. Must support transactions (Atlas does) so cabs are not double-booked |
| Database code | **Mongoose (decided)**, in `*.service.ts` | Owner's choice. Zod still checks form input |
| Payments | Razorpay | Supports UPI and cards in India |
| Admin login | Better Auth | Works with MongoDB |
| Email | Resend or the client's SMTP | Removes the need for WordPress mail |
| Images | Cloudinary or S3 storage | Photos should not be stored in MongoDB |
| Hosting | Keep the VPS + nginx setup the code mentions | Confirm this is the real host |
| Customer accounts | No, guest checkout first | Less to build |

---

## 6. Change log

Copy this block for each feature:

```text
### YYYY-MM-DD: Feature name
Status:
Approach:
New files:
Changed files (what and why):
Database / env changes:
Tested:
Left to do:
```

### 2026-12-03: Project analysis
- **Status:** Done
- **Approach:** Read the routes, API code, booking code and data providers; ran type check, lint and build.
- **New files:** `plan.md`
- **Changed files:** none. (`package-lock.json` was already modified before this work.)
- **Database / env changes:** none
- **Tested:** type check, lint and build pass. Pages were not clicked through in a browser, and no real enquiry was sent.
- **Left to do:** agree on section 5, then start phase 1.

### 2026-12-03: Feature folders
- **Status:** Done
- **Approach:** Moved files with a script that also rewrote the imports. UI goes in `components/`, server code in `server/`, and code used by both sides stays at the feature root.
- **New files:** `enquiry/enquiry.types.ts` (the `EnquiryResponse` type, taken out of `enquiry.schema.ts`) and `.gitkeep` files in empty folders.
- **Moved:** 90 files, mainly UI files into `components/`. Renames:
  - `enquiry/server/submit-enquiry.ts` → `enquiry.service.ts`
  - `cabs/server/submit-cab-enquiry.ts` → `cabs.service.ts`
  - `cabs/cab-enquiry.schema.ts` → `cabs.schema.ts`
  - `cab-booking/review-types.ts` → `cab-booking.types.ts`
- **Moved into `pages/server/`:** `rss.ts` and `legacy-metadata.ts`.
- **Changed files:** imports in pages, API routes and features.
- **Owner added:** `src/lib`, `src/server`, `src/app/admin`, `src/features/admin`, `src/features/enquiry/components` (all were empty).
- **Database / env changes:** none
- **Tested:** type check, lint and build pass. 12 pages return 200, an unknown tour returns 404, and both form APIs reject empty input with 422.
- **Left to do:** backend foundation.

### 2026-12-03: Database changed to MongoDB
- **Status:** Decided; nothing installed
- **Approach:** MongoDB replaces Supabase. The folder layout stays the same. Login and image storage now need their own tools, because MongoDB does not include them.
- **New files:** none
- **Changed files:** `plan.md`
- **Database / env changes:** `MONGODB_URI` and `MONGODB_DB_NAME` will go in `.env.local`
- **Left to do:** owner adds the connection string, then the backend foundation starts.

### 2026-12-03: MongoDB connection
- **Status:** Done
- **Approach:** The app shares one connection, opened when first needed. If connecting fails, the next request tries again. It gives up after 5 seconds. Only `*.repository.ts` files should import it.
- **New files:** `src/server/db/mongodb.ts` (created by the owner; code added)
- **Changed files:**
  - `src/config/server-env.ts`: reads and checks `MONGODB_URI` and `MONGODB_DB_NAME`
  - `package.json`, `package-lock.json`: added `mongodb` 7.9.1
- **Database / env changes:** moved `src/.env.local` to the project root, where Next.js reads it. Nothing was written to the database.
- **Tested:** connected to the real database `kanjawa-dev` using a temporary route, since deleted. Type check, lint and build pass. The build also works without `.env.local`. The connection string is not in the browser files.
- **Left to do:** rest of phase 1.

### 2026-12-03: Connection changed to Mongoose
- **Status:** Done. Replaces the connection code in the entry above.
- **Approach:** `connectDb()` opens one shared Mongoose connection when first needed. If connecting fails, the next request tries again. It gives up after 5 seconds.
- **New files:** none
- **Changed files:**
  - `src/server/db/mongodb.ts`: rewritten with Mongoose
  - `package.json`, `package-lock.json`: removed `mongodb`, added `mongoose` 9.13.2
- **Database / env changes:** none. Mongoose installs `mongodb` for its own use; our code must not import it.
- **Tested:** connected to `kanjawa-dev` using a temporary route, since deleted. A wrong address fails after about 5 seconds and the home page still loads. Type check, lint and build pass.
- **Left to do:** rest of phase 1.

### 2026-12-03: Shared API errors, responses and health route
- **Status:** Done
- **Approach:** Routes wrap their code in `withErrorHandler`. Code throws `ApiError`, and the wrapper turns it into one standard response.
- **New files (by the owner, then fixed):**
  - `src/server/utils/api-error.ts`: added `SERVICE_UNAVAILABLE`, the three enquiry codes, `rateLimited()` and `serviceUnavailable()`
  - `src/server/utils/api-response.ts`: can send the `Retry-After` header
  - `src/server/utils/with-error-handler.ts`: lets `redirect()` and `notFound()` work; returns 503 when the database is down
  - `src/app/api/health/route.ts`: hides private details and fails if there is no database to check
- **Changed files:** none outside the new files
- **Database / env changes:** none
- **Tested:** in a separate copy, with the real database, two wrong addresses and no env file. Type check, lint and build pass.
- **Owner's decision:** no input helper. JSON, Zod and Mongoose errors in our own code can still look like user mistakes and are not logged.
- **Left to do:** the enquiry routes still use their own response code.

### 2026-12-03: Enquiry database schema
- **Status:** Done; nothing uses it yet
- **Approach:** Zod (`enquiry.schema.ts`) still checks the form. The new Mongoose schema decides how an enquiry is saved, and reuses the same limits.
- **New files:** `src/features/enquiry/server/enquiry.model.ts`
- **Changed files:** none
- **Database / env changes:** will use the `enquiries` collection. Nothing has been created yet.
- **Not saved:** `website`, the hidden field that catches bots.
- **Tested:** valid data is accepted and 9 kinds of bad data are rejected, without using the database. Type check, lint and build pass.
- **Left to do:** repository and service. The "no duplicates" rule needs a test on the real database. The cab form needs its own schema.

### 2026-12-03: One reply type for enquiries
- **Status:** Done
- **Approach:** `EnquiryResponse` is now another name for `ApiBody`, so the reply shape is defined once, in `api-response.ts`.
- **New files:** none
- **Changed files:** `src/features/enquiry/enquiry.types.ts`
- **Database / env changes:** none
- **Tested:** type check, lint and build.

### 2026-12-03: Enquiry form saves to MongoDB
- **Status:** Done
- **Approach:** No repository files. The service checks the form, limits spam and saves with Mongoose. Sending the same form twice saves it once.
- **New files:** `src/features/cabs/server/cf7-gateway.ts` (moved from enquiry)
- **Deleted files:** `enquiry-flow.ts` and `cf7-gateway.ts` in `src/features/enquiry/server/`
- **Changed files:**
  - `enquiry.service.ts`: saves to MongoDB; WordPress removed
  - `http.ts` and both form routes: use the shared errors and responses
  - `cabs.service.ts`: now holds its own WordPress code
  - `api-error.ts`: removed `NOT_CONFIGURED`, `UPSTREAM_REJECTED`, `UPSTREAM_UNAVAILABLE`, `OUTCOME_UNKNOWN`
  - `with-error-handler.ts`: shares its two database error checks
  - `server-env.ts`: removed the two enquiry WordPress settings
- **Database / env changes:** MongoDB created the `enquiries` collection and its indexes. It holds one test enquiry.
- **Tested:** both form APIs, the real database, a database that is down, and a fake WordPress for cabs. Type check, lint and build pass.
- **Left to do:** save the cab form in MongoDB, then delete its WordPress code. No one is notified of new enquiries yet.

### 2026-12-03: Enquiry service rewritten
- **Status:** Done
- **Approach:** Uses the owner's version, which lists every saved field. Keeps the call-or-WhatsApp message when the database is down, and the wait time when there are too many enquiries.
- **New files:** none
- **Changed files:**
  - `enquiry.service.ts`: `submitEnquiry` is now `createEnquiry` and returns `{ id, message }`
  - `src/app/api/enquiry/route.ts`: sends only the message, so bots can't tell they were caught
- **Database / env changes:** one more test enquiry
- **Tested:** real database, repeated form, bot, bad form, too many forms, database down. Type check, lint and build.
- **Left to do:** cab form.

### 2026-12-03: Calendar fixes
- **Status:** Done
- **Approach:** The calendar opened behind the popup. It now opens in front. Dates in the first week also sat under the wrong weekday; each day now has a fixed width.
- **New files:** none
- **Changed files:** `src/ui/date-picker.tsx` and `src/features/cab-booking/components/fields.tsx`
- **Database / env changes:** test enquiry only
- **Tested:** in a browser: popup calendar on desktop and phone size, taxi package calendar, and the full enquiry form. Type check, lint and build.
- **Known problem, not fixed:** in `npm run dev`, some pages (tours, cars, about) come back empty. The last commit does the same. The production build works.

### 2026-12-03: Shared request file
- **Status:** Done
- **Approach:** Both form routes read the request with `readJsonBody` and `getClientIp`.
- **New files (by the owner):** `src/server/http/request.ts`
- **Deleted files:** `src/features/enquiry/server/http.ts`
- **Changed files:** `src/app/api/enquiry/route.ts` (by the owner) and `src/app/api/cab-enquiry/route.ts`
- **Database / env changes:** one more test enquiry
- **Tested:** both form APIs, with a fake WordPress for cabs. Type check, lint and build.
- **Left to do:** save the cab form in MongoDB.
