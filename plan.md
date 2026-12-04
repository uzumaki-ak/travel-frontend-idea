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
| Phase 2: save enquiries | Both forms save to MongoDB, tested on the real database | No cab form on any page until the owner confirms its design; test with Postman. Admin email on each new enquiry (Resend) done; one real send made. Left: shared rate limit |
| Phase 1: backend foundation | In progress | MongoDB connection, error handling and health route done. Left: logger, indexes, tests, CI |
| Phase 3: admin foundation | Done (4 Dec 2026): steps 1–7, including the audit log | Restart `npm run dev` once (stale service modules). Next: owner decides (content into MongoDB, cab bookings, …) |
| Phase 7 (early): content into MongoDB | Experiences done (4 Dec 2026): website reads MongoDB, import script, admin API, admin list and edit screens. | Owner's database is for testing only; the JSON files in `src/content` are the source and `npm run content:import` fills any database (the client's at launch). Next: destinations, then tours, cab pages, other pages, home settings |

---

## 2. Where the project stands (3 Dec 2026)

**Checks:** type check, lint and production build all pass. There are no automated tests.

### What works

- Public pages: home, tours (93), cab pages (14), old-site pages (79), and the Meghalaya destination, experiences and taxi package pages.
- Old WordPress links and photos redirect to their new addresses (`src/proxy.ts`).
- Cab search calculates fares on the server.
- `POST /api/enquiry/` and `POST /api/cab-enquiry/` check the input, limit spam, and save to MongoDB (`enquiries`, `cab_enquiries`). WordPress is no longer used by any form.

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

### Admin foundation (agreed 4 Dec 2026; all 7 steps built)

The owner's structure, plus enquiry screens, an audit log, an admin root layout, the proxy/robots changes, and three fixes (marked **fix**). `NEW` everywhere below.

```text
scripts/
  create-admin.ts                 creates the FIRST admin (role "admin"); asks for the password in the terminal

src/
  server/                         shared tools, no database access
    auth/
      password.ts                 hash / verify with Node's built-in scrypt (no package)
      session.ts                  session COOKIE only: set, read, clear (fix 3: no database calls here)
      permissions.ts              PERMISSIONS list + labels, hasPermission(user, p); pure, no database
    utils/
      rate-limit.ts               moved from features/enquiry/server/request-guards.ts; also limits logins

  features/
    auth/
      auth.schema.ts              zod: login, change password
      components/
        login-form.tsx
        change-password-form.tsx
      server/
        user.model.ts             collection admin_users
        session.model.ts          collection admin_sessions
        auth.service.ts           login, logout, getSessionUser, changeOwnPassword
        guards.ts                 requireUser, requirePermission, requireRole (page versions redirect;
                                  API versions throw 401/403 and check Origin). Fix 2: lives here, next to
                                  the models, so src/server never imports a feature
    staff/                        staff management (admin role only)
      staff.schema.ts             zod: create staff, update permissions / role / active
      components/
        staff-table.tsx
        staff-form.tsx
        permission-picker.tsx     checkboxes grouped by section, View / Edit
      server/
        staff.service.ts          createStaff, updateStaff, setActive, resetPassword + safety rules
    admin-shell/
      components/
        admin-sidebar.tsx         shows only the sections the user may see
        admin-header.tsx          user menu, logout
    audit/                        ADDED
      server/
        audit.model.ts            collection audit_log
        audit.service.ts          recordAudit(); called by every admin change
    enquiry/server/enquiry.service.ts      ADDED: listEnquiries, getEnquiry, updateEnquiry (status, note)
    cabs/server/cabs.service.ts            ADDED: the same three for cab enquiries
    (enquiry and cabs also get components/ for the admin table and detail view)

  app/
    admin/
      layout.tsx                  ADDED: noindex, no public header/footer
      login/page.tsx
      (panel)/
        layout.tsx                requireUser() inside <Suspense> → sidebar + header
        page.tsx                  dashboard: counts of new enquiries
        account/page.tsx          change own password (also the forced first-login page)
        enquiries/page.tsx        ADDED: list, filter by status, pages
        enquiries/[id]/page.tsx   ADDED: detail, status, note
        cab-enquiries/page.tsx    ADDED
        cab-enquiries/[id]/page.tsx ADDED
        staff/                    requireRole("admin")
          page.tsx                list
          new/page.tsx            add staff
          [id]/page.tsx           edit permissions, deactivate, reset password
    api/admin/
      auth/login/route.ts
      auth/logout/route.ts
      account/password/route.ts
      staff/route.ts              POST create
      staff/[id]/route.ts         PATCH permissions / active / role
      staff/[id]/password/route.ts POST reset to a new temporary password
      enquiries/[id]/route.ts     ADDED: PATCH status / note
      cab-enquiries/[id]/route.ts ADDED: PATCH status / note

  proxy.ts                        ADDED: let /admin/ through (today "/:page" turns it into a 404);
                                  no session cookie → /admin/login/ (quick check only, no database)
  app/robots.ts                   ADDED: Disallow /admin/
```

**Request path:** API route → `requirePermission` / `requireRole` (API version) → feature schema → service → database. Pages call the page versions. Services that return admin data also check the user, so a page that forgets cannot read it.

**Permissions (first list):** `enquiries:view`, `enquiries:edit`, `cab_enquiries:view`, `cab_enquiries:edit`. The `admin` role has every permission and manages staff; `staff` has only what is ticked. New sections (content, bookings) add their own pairs.

**Collections:**

| Collection | Fields |
|---|---|
| `admin_users` | `email` (unique, lower case), `name`, `passwordHash`, `role` (`admin` / `staff`), `permissions[]`, `active`, `mustChangePassword`, `lastLoginAt`, `passwordChangedAt`, timestamps |
| `admin_sessions` | `tokenHash` (unique), `userId`, `expiresAt` (TTL index: MongoDB deletes expired rows), `lastSeenAt`, `ip`, `userAgent` |
| `audit_log` | `userId`, `action` (e.g. `enquiry.status`), `target` (type + id), `before`, `after`, `at` |

**Sessions:** a random 32-byte token in an httpOnly cookie; only its SHA-256 hash is stored. Lasts 7 days. Logout, deactivation and a password change delete the user's sessions. `getSessionUser` uses React `cache()` (one lookup per page render) and checks the database on every request. Not `"use cache: private"`: that can keep a logged-out user in the browser's router cache for minutes. Anything reading the session sits inside `<Suspense>`.

**Security:**
- Fix 1 (CSRF): API routes are not protected like Server Actions. The API guards reject a request whose `Origin` is not this site, and the cookie is `sameSite: strict`, `secure` in production.
- Login: same error for a wrong email and a wrong password; rate limited per IP and per email.
- Temporary passwords set `mustChangePassword`; until it is changed, every page sends the user to `account/`.
- Staff safety rules: you cannot deactivate yourself or change your own role, and the last active admin cannot be removed or demoted.

**Not in the foundation:** content editing, image uploads, password-reset email, two-factor login.

**Build steps:**
1. `password.ts`, `session.ts`, `permissions.ts`, user and session models, `auth.service.ts`, `guards.ts`
2. `scripts/create-admin.ts`, first admin login
3. Login, logout, admin layouts, `proxy.ts` and `robots.ts`, admin-shell
4. Account page: change password, forced first-login change
5. Staff management
6. Enquiry and cab enquiry lists and detail pages
7. Audit log on every change

---

## 4. Build order

| Phase | Work | Done when |
|---|---|---|
| 1. Foundation | MongoDB connection, indexes, env checks, errors, logger, health route, CI | App connects to the database and tests run |
| 2. Enquiries | Save every enquiry, then send the email; keep WordPress as an optional sender; shared rate limit | An enquiry survives a failed email |
| 3. Admin login | Login, roles and permissions, staff management, enquiry lists, audit log | Staff can see and update enquiries |
| 4. Cab bookings | Booking API, stock per date, 15-minute hold, server fares | Two people cannot take the last cab |
| 5. Payments | Order, signed webhook, part/full payment, refunds | Only a verified payment confirms a booking |
| 6. Packages and experiences | Reuse booking and payment code | Both can be booked online |
| 7. Content admin | Move JSON to the database, image uploads, fix proxy page names | New pages appear without a rebuild |
| 8. Launch | Real data, security headers, backups, monitoring, load test | Launch checklist passes |

Booking states: `pending_payment → confirmed → completed`, or `expired` / `cancelled`. Payments and refunds have their own records and states.

First collections: `enquiries`, `outbox`, `admin_users`, `admin_sessions`, `customers`, `vehicles`, `routes`, `fares`, `service_areas`, `bookings`, `cab_holds`, `payments`, `refunds`, `audit_log`.

---

## 5. Decisions needed

MongoDB is decided and connected. The other rows are suggestions.

| Choice | Suggested | Why |
|---|---|---|
| Database | **MongoDB (decided)** | Owner's own database with new test data. Client's keys are not used. Must support transactions (Atlas does) so cabs are not double-booked |
| Database code | **Mongoose (decided)**, in `*.service.ts` | Owner's choice. Zod still checks form input |
| Payments | Razorpay | Supports UPI and cards in India |
| Admin login | **Own auth (decided)**: scrypt passwords, sessions in MongoDB, roles + permissions | A few staff and no public sign-up; no extra package. Two-factor login and password-reset email can be added later |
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
- **Known problem:** in `npm run dev`, some pages (tours, cars, about) came back empty. Fixed on 4 Dec, see "Blank pages in dev".

### 2026-12-03: Shared request file
- **Status:** Done
- **Approach:** Both form routes read the request with `readJsonBody` and `getClientIp`.
- **New files (by the owner):** `src/server/http/request.ts`
- **Deleted files:** `src/features/enquiry/server/http.ts`
- **Changed files:** `src/app/api/enquiry/route.ts` (by the owner) and `src/app/api/cab-enquiry/route.ts`
- **Database / env changes:** one more test enquiry
- **Tested:** both form APIs, with a fake WordPress for cabs. Type check, lint and build.
- **Left to do:** save the cab form in MongoDB.

### 2026-12-04: Blank pages in dev
- **Status:** Done
- **Cause:** not the move into `components/`. In `next dev` (Next 16.4.6), any URL caught by a `src/proxy.ts` matcher written with a trailing slash (`/:page/`, `/tours/:slug/`, `/cars/page/:n/` …) got an empty `200` reply. The proxy never ran for it, and nothing was logged. That covered almost every page except `/`. Matchers without a trailing slash (`/`, `/wp-content/uploads/:path*`, the sitemap one) already worked. The production build was not affected.
- **Approach:** wrote the matchers without the trailing slash (`/tours/:slug`, `/:page` …). Next matches them against the path minus its trailing slash, so the same URLs still reach the proxy. `trailingSlash: true` and all URLs stay the same. `/:page` now also catches files like `/favicon.ico`; the proxy lets those through unchanged.
- **New files:** none
- **Changed files:** `src/proxy.ts`: matcher patterns, plus a comment on why
- **Database / env changes:** none
- **Tested:** 22 URLs on both `next dev` and `next start`: pages, tour and cab pages, an unknown tour (404), an unknown page (404), old-site redirects (`/tours/page/1/`, `/cars/page/2/`, `/?p=37`, `/sitemap_index.xml`), favicon and robots. Dev and production give the same codes. Type check, lint and build pass.
- **Left to do:** save the cab form in MongoDB.

### 2026-12-04: Cab enquiry database schema
- **Status:** Done; nothing uses it yet
- **Approach:** Same pattern as `enquiry.model.ts`. Zod (`cabs.schema.ts`) still checks the form, including that each dropdown value is one of today's options in `content/cabs/form.json` and that the date hasn't passed. The Mongoose schema only checks the shape of the data, so an old cab enquiry still saves after the options change. Field names match the form (`pickup`, `drop`, `date`, `time`, `vehicle`, `name`, `email`, `countryCode`, `phone`, `page`), plus `status` (`new` / `contacted` / `closed`), `adminNote` and timestamps.
- **New files:** `src/features/cabs/server/cabs.model.ts` (`CabEnquiryModel`, `CAB_ENQUIRY_STATUSES`)
- **Changed files:** none
- **Database / env changes:** will use the `cab_enquiries` collection, unique index on `submissionId`, and `{ status, createdAt }` for the admin list. Nothing created yet.
- **Rules:** `date` is `YYYY-MM-DD` text; `time` is `08:15 AM` style; `phone` exactly 10 digits; `countryCode` like `+91`; dropdown values up to 100 characters; name and email limits from `CAB_LIMITS`; email saved in lower case.
- **Not saved:** `website`, the hidden field that catches bots.
- **Tested:** without the database: all 41 times, 204 country codes and every location and vehicle in `form.json` are accepted; 12 kinds of bad data are rejected. Type check, lint and build pass.
- **For the service:** the form allows `page: ""`, but the model needs 1–120 characters, so leave `page` out when it is empty.
- **Left to do:** rewrite `cabs.service.ts` to save with this model, then delete `cf7-gateway.ts`, the `ENQUIRY_CF7_*` settings and the in-memory `recallOutcome` / `rememberOutcome`. The "no duplicates" rule needs a test on the real database (Atlas must allow this computer's IP).

### 2026-12-04: Cab enquiry form saves to MongoDB
- **Status:** Done in code. Saving to the real database is **not tested yet**: Atlas refuses this computer's IP.
- **Approach:** Same steps as the enquiry form: validate (zod) → bot trap → rate limit → connect → save. A repeated `submissionId` (double click, retry) is answered with success and saved once, using the unique index instead of the in-memory memory of past answers. If the database is down the visitor gets a 503 with the call/WhatsApp number, and the error is logged as `[cab-enquiry]`.
- **New files:** none (model added in the entry above)
- **Deleted files:** `src/features/cabs/server/cf7-gateway.ts`
- **Changed files:**
  - `cabs.service.ts`: `submitCabEnquiry` (WordPress) is now `createCabEnquiry`, returns `{ id, message }`; `toCabDate` removed; an empty `page` is not saved
  - `src/app/api/cab-enquiry/route.ts`: sends only the message, like `/api/enquiry/`
  - `src/config/server-env.ts`: removed `ENQUIRY_CF7_ORIGIN` and `ENQUIRY_CF7_CAB_FORM_ID`
  - `request-guards.ts`: removed `recallOutcome` / `rememberOutcome` (no longer used)
  - `README.md`: env table now lists `MONGODB_URI` and `MONGODB_DB_NAME` instead of the old CF7 settings
- **Kept on purpose:** `cf7FormId` in `src/content/cabs/form.json`. It comes from `scripts/sync-cabs-snapshot.mjs` and `content/cabs.ts` requires it. It is not used for sending.
- **Database / env changes:** `ENQUIRY_CF7_*` can be deleted from any `.env` file (none in `.env.local`). The `cab_enquiries` collection and its indexes are created on the first save.
- **Tested:** on `next dev` with the database unreachable: empty form (422 with every field), bad JSON (400), past date and unknown vehicle (422 with those two fields), bot (200, nothing saved), valid form (503 with the phone number, cause logged). Type check, lint and build pass.
- **Left to do:** once Atlas allows this IP: send a real cab enquiry, send the same one twice (expect one document), check an empty `page` saves, and check the indexes. Then notify the admin of new enquiries.

### 2026-12-04: Cab enquiries tested on the real database; index fix
- **Status:** Done
- **Found:**
  1. **Duplicates were saved.** The same cab form sent twice made two documents, and `cab_enquiries` had no unique index. Mongoose builds indexes once, when a model is first loaded (`Model.init()` keeps that first attempt and never retries). The dev server first loaded the cab model while Atlas was refusing this IP, so the indexes were never built. Saving also never waits for indexes. The same could happen to `enquiries` after any start with the database down.
  2. **The cab enquiry form is not on any page.** `CabEnquiryForm` has not been rendered since commit `3f68ee1` ("Cab booking on the cab pages"). `/cars/` and `/cars/<slug>/` show the booking box instead. Only the API can be tested now.
- **Approach:** new `ensureIndexes(model)` in `src/server/db/mongodb.ts`. Both services call it after `connectDb()`. It builds the model's indexes once per server start and tries again on the next request if that fails. A failure is logged (`[db] Could not build indexes…`) but does not stop the save.
- **New files:** none
- **Changed files:** `src/server/db/mongodb.ts` (`ensureIndexes`), `cabs.service.ts` and `enquiry.service.ts` (call it)
- **Database / env changes:** `cab_enquiries` now has the unique `submissionId` index and `{ status, createdAt }`. It holds 3 test enquiries (name "Claude Test"). One extra duplicate test copy was deleted so the unique index could be built. `enquiries` already had its indexes.
- **Tested:** real database: valid form saved; name trimmed, email lower-cased, status `new`; the same form twice saves once; empty `page` left out; real `page` saved; health route says connected. Type check and lint pass.
- **Owner's decision:** no cab form on any page for now. The owner will confirm how it should look and work first. Test with Postman on `POST /api/cab-enquiry/`.
- **Left to do:** cab form design (owner), then the form on the page. Notify the admin of new enquiries.

### 2026-12-04: Email the admin about new enquiries (Resend)
- **Status:** Done. One real cab enquiry sent on 4 Dec (owner to confirm it arrived).
- **Approach:**
  1. An email problem never fails the form. The enquiry is saved first; `sendEmail` / `notifyAdmin` never throw, and log problems as `[email] …`.
  2. Sent with Next.js `after()`, so the visitor gets "Thank you" without waiting for Resend. Only a new save sends: bots and repeated forms do not. Resend `idempotencyKey` = `enquiry/<submissionId>` or `cab-enquiry/<submissionId>` as an extra guard.
  3. `replyTo` = the customer's email, so Reply in the inbox goes to the customer.
  4. Missing or wrong email settings → emails are skipped with one warning (names only, never values); forms still save. Settings are read on first send, so builds and pages stay quiet.
  5. Templates are plain HTML strings with inline styles, plus a plain-text copy. Every form value is HTML-escaped; line breaks are removed from the subject. Waits at most 15 s for Resend.
- **New files:**
  - `src/server/email/client.ts`: the Resend client, made on first use, or null when email is not set up
  - `src/server/email/send-email.ts`: `sendEmail()` and `notifyAdmin()` (to `ADMIN_EMAIL`)
  - `src/server/email/templates/layout.ts`: shared escaping, table layout, date, phone and link helpers
  - `src/server/email/templates/enquiry.ts`: `enquiryEmail()`: name, phone (call and WhatsApp links), email, travel date, travellers, tour link, message, received time (IST), id
  - `src/server/email/templates/cab-enquiry.ts`: `cabEnquiryEmail()`: route, pickup day and time, vehicle, name, phone, email, cab page link, received time, id
- **Changed files:**
  - `src/config/server-env.ts`: `getEmailEnv()` reads and checks `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL` (comma list allowed)
  - `enquiry.service.ts`, `cabs.service.ts`: `after(() => notifyAdmin(…))` after a new save
  - `package.json`, `package-lock.json`: added `resend` 6.41.0
  - `README.md`: the three email settings
- **Database / env changes:** `.env.local` already holds the three settings (added by the owner). `EMAIL_FROM` uses `resend.dev`, which only delivers to the Resend account's own address: verify the client's domain in Resend before launch.
- **Tested:** offline: both templates render, a `<script>` name is escaped, line breaks in the message are kept and removed from the subject; settings missing → skipped with one warning; wrong settings → skipped, warning names each bad setting; invalid key → Resend's 401 logged, nothing thrown. On `next dev`: empty forms 422, bot 200 with no email. Type check, lint and build pass.
- **Real send (4 Dec):** one cab enquiry through `next dev` (`submissionId` 279a0ade…, saved once as `6b125407c4f5358e5d1db25e`). The visitor got 200 in 1.5 s; no `[email]` error was logged. The Resend key is send-only, so the API can't confirm delivery: check the `ADMIN_EMAIL` inbox and the Resend dashboard.
- **Added after the send:** a successful send now logs `[email] Sent <Resend id>` (id only, no customer details).
- **Left to do:** owner checks the email arrived and Reply goes to the customer; the general enquiry email has not been sent for real. Later: confirmation email to the customer, a shared rate limit, a verified sending domain.

### 2026-12-04: Admin foundation structure agreed
- **Status:** Planned only; no code
- **Approach:** the owner's structure (roles plus per-section View/Edit permissions; `features/auth`, `features/staff`, `features/admin-shell`; API routes under `app/api/admin/`), plus: enquiry and cab enquiry screens, an audit log, `app/admin/layout.tsx`, and the `proxy.ts` / `robots.ts` changes. Three fixes: API guards check `Origin` (CSRF) with a `sameSite: strict` cookie; guards live in `features/auth/server/` so `src/server` never imports a feature; `server/auth/session.ts` only handles the cookie. Own auth chosen over Better Auth. Full layout in section 3, "Admin foundation".
- **New files:** none
- **Changed files:** `plan.md` (sections 1, 3, 4 and 5)
- **Database / env changes:** none yet. Will add `admin_users`, `admin_sessions`, `audit_log`. No new env settings.
- **Left to do:** build step 1 when the owner says.

### 2026-12-04: Admin step 1 (part): models, passwords, session cookie, permissions
- **Status:** Done; nothing uses these yet. The auth service and guards are left out on the owner's request.
- **Approach:**
  - Passwords: Node's built-in scrypt (N = 2^15, r = 8, p = 1, about 32 MB and 100 ms each), 16-byte random salt. Stored as `scrypt$N$r$p$salt$hash`, so the cost can be raised later; `needsRehash()` says when. Checks compare in constant time and never throw. Passwords are normalized (NFKC) first. Rules: 12 to 128 characters (`PASSWORD_RULES`).
  - Permissions: roles `admin` (everything) and `staff` (only what is ticked); sections `enquiries` and `cab_enquiries`, each with View and Edit. Edit includes View. An inactive user may do nothing. `normalizePermissions()` cleans a list before saving.
  - Session cookie: random 32-byte token (base64url) in `kajaawa_admin_session`, httpOnly, `sameSite: strict`, `secure` in production, path `/`, 7 days. Only the token's SHA-256 hash goes in the database. A cookie that isn't shaped like a token is ignored.
  - Models: `admin_users` (unique lower-case email, `passwordHash` hidden from queries unless asked for, role, permissions, active, mustChangePassword defaulting to true, lastLoginAt, passwordChangedAt) and `admin_sessions` (unique tokenHash, userId, expiresAt with a TTL index, lastSeenAt, ip, userAgent).
- **New files:** `src/server/auth/password.ts`, `src/server/auth/permissions.ts`, `src/server/auth/session.ts`, `src/features/auth/server/user.model.ts`, `src/features/auth/server/session.model.ts`
- **Changed files:** `src/config/server-env.ts`: `isProduction` (for the secure cookie), so only `src/config` reads `process.env`
- **Database / env changes:** none yet. The collections are created on the first save.
- **Tested:** offline, 35 checks: hashing, wrong password, salt, NFKC, damaged and planted hashes, too-long passwords, rehash detection; every permission rule; token and hash shapes, 7-day expiry; both models accept good data and reject bad email, plain-text password, unknown role or permission, raw token instead of hash; `passwordHash` hidden; TTL index present. Type check, lint and build pass. **Not tested yet:** setting, reading and clearing the cookie, which only works inside a request; it gets tested with the login route.
- **Note:** `src/features/admin/` (owner-made, holds `.gitkeep` only) is not in the agreed structure. Left in place; delete it if not needed.
- **Left to do:** `auth.service.ts` and `guards.ts`, then step 2 (`create-admin` script).

### 2026-12-04: Admin step 1 (rest): auth service and guards
- **Status:** Done; no page or route uses them yet.
- **Approach:**
  - `auth.service.ts`: `login` (form check, limits, password check, session row, cookie), `logout` (deletes the row, always clears the cookie), `getSessionUser` (cookie → session row that hasn't expired → active user; React `cache()` per render, database checked every request), `touchSession` (`lastSeenAt`, at most every 5 minutes, API only), `changeOwnPassword` (needs the current password; clears `mustChangePassword`; logs out the user's other browsers, keeps this one).
  - Wrong email, wrong password and a deactivated account all answer 401 "Wrong email or password." An unknown email is still checked against a dummy hash, so it takes the same time.
  - Limits (in memory): 20 login attempts per IP and 5 failed logins per email per 15 minutes (a success clears the email count); 5 wrong current passwords per user per 15 minutes. Side effect: anyone can lock an account's logins for 15 minutes by failing 5 times; acceptable for now.
  - `guards.ts`: page versions `requireUser`, `requirePermission`, `requireRole` redirect (no session → `/admin/login/`, must change password → `/admin/account/`, no access → `/admin/`). API versions `requireUserApi`, `requirePermissionApi`, `requireRoleApi` throw 401/403 and run `assertSameOrigin`. `{ allowPasswordChange: true }` lets the account page and change-password API through. Next.js `forbidden()` is experimental, so it is not used.
  - `assertSameOrigin` (CSRF): for POST/PATCH/DELETE, refuses `Sec-Fetch-Site: cross-site` and an `Origin` that isn't this host (`X-Forwarded-Host` or `Host`). No `Origin` at all (Postman, curl) is allowed: such tools have no victim's cookie. Login routes must call it too.
  - `auth.schema.ts` (zod/mini, browser and server): login (email lower-cased; any password up to 128) and change password (new 12–128 characters, no leading/trailing space, confirmation must match, must differ from the current one). `PASSWORD_LIMITS` lives here so the browser can use it; `password.ts` now only has `MAX_PASSWORD_LENGTH` (128) as a CPU guard, and `hashPassword` refuses longer input.
  - Rate limits moved: `src/server/utils/rate-limit.ts` with `createRateLimiter(name, { windowMs, max })` (`take`, `peek`, `reset`), kept on `globalThis` so dev reloads and route bundles share counts. `formSubmissionLimit` keeps the old shared 5 per 10 minutes for both public forms.
- **New files:** `src/features/auth/auth.schema.ts`, `src/features/auth/server/auth.service.ts`, `src/features/auth/server/guards.ts`, `src/server/utils/rate-limit.ts`
- **Deleted files:** `src/features/enquiry/server/request-guards.ts`
- **Changed files:** `password.ts` (`PASSWORD_RULES` → `MAX_PASSWORD_LENGTH`), `enquiry.service.ts` and `cabs.service.ts` (use `formSubmissionLimit`)
- **Database / env changes:** `admin_users` and `admin_sessions` now exist with their indexes (unique email; role+active; unique tokenHash; userId; TTL on expiresAt). Both are empty: the 3 test users and their sessions were deleted.
- **Tested** on `next dev` and the real database, through a temporary route (deleted): no cookie → 401 / redirect to login; empty login 422; wrong password, unknown email and deactivated account → same 401; login with an upper-case email works; cookie is HttpOnly, SameSite=strict, Path=/, 7 days; no password or token hash in replies; admin passes every guard; Origin from another site and `Sec-Fetch-Site: cross-site` → 403, own Origin and no Origin → 200; staff who must change password → 403 / redirect to account, allowed with `allowPasswordChange`; wrong current password, short and mismatched new password → 422; change works and the old password stops working; a second browser is logged out by a password change while this one stays in; staff permission and role checks → 403; logout clears the cookie and the next request is 401; deactivating a logged-in user → 401 on the next request; 5 failed logins → 429 with Retry-After. Session rows hold only the 64-character hash. Type check, lint and build pass. **Not re-tested:** a full public form submission with the moved limiter (same logic, type-checked).
- **Note for routes:** `SessionUser` includes `sessionId` (a database id, not the token). Admin API replies should send only what the page needs.
- **Left to do:** step 2, `scripts/create-admin.ts`.

### 2026-12-04: Admin step 2: create-admin script
- **Status:** Done. No admin user exists yet (the test one was deleted).
- **How to use:** `npm run admin:create`, or `npm run admin:create -- --email owner@example.com --name "Owner Name"`. Asks for anything missing, then the password twice with nothing shown. `--password-stdin` reads the password from the first line of standard input instead, for automation; never put a password on the command line.
- **Approach:** loads `.env.local` (then `.env`) with Node's built-in `process.loadEnvFile`, then imports the app's own code: `connectDb`, `ensureIndexes`, `hashPassword`, `UserModel`, and the email and new-password rules from `auth.schema.ts`. Connects before asking for the password, so it refuses early. Saves role `admin`, `mustChangePassword: false` (the owner chose the password), `passwordChangedAt`. Exit code 0 on success, 1 when refused.
- **Refuses:** an admin already exists (more people are added from the Staff page), the email is already used, an invalid email or name (1–80 characters), a password that breaks the rules, no terminal without `--password-stdin`.
- **New files:** `scripts/create-admin.ts`
- **Changed files:** `package.json` / `package-lock.json`: `admin:create` script; dev dependency `tsx` 4.23.15 (runs TypeScript with the `@/` paths and the `react-server` condition that `server-only` needs)
- **Database / env changes:** none left; a test admin was created and deleted.
- **Tested** on the real database with `--password-stdin`: bad email, missing name, short password, no terminal → refused with exit 1; valid run with an upper-case email → saved lower-cased, name trimmed, role admin, active, no forced change, password verifies and a wrong one doesn't; a second run → "An admin already exists". Lint and build pass. **Not tested:** the hidden typing prompt, which needs a real terminal; the owner will use it to create the first admin.
- **Not covered:** recovering a locked-out or forgotten admin password. There is no reset email yet; a `--reset-password` mode could be added to this script.
- **Left to do:** step 3.

### 2026-12-04: Admin step 3: login, logout, admin frame, dashboard
- **Status:** Done
- **UI choice:** no shadcn. `globals.css` removes Tailwind's colours and defines the site's own nine, and shadcn would add its own colour variables and base styles that would change the public site. The admin uses the site's tokens and fonts (river-deep sidebar, jade highlights, mandarin primary buttons, cloud background), the hand-drawn icon set, and the Radix Dialog and Popover packages already installed.
- **New files:**
  - `src/config/admin.ts`: `ADMIN_SESSION_COOKIE`, `ADMIN_PATHS` (no server-only, so the proxy and client code can use them)
  - `src/app/api/admin/auth/login/route.ts` (POST `{ email, password }` → `{ name, mustChangePassword, redirectTo }`), `src/app/api/admin/auth/logout/route.ts` (POST). Both call `assertSameOrigin`.
  - `src/app/admin/layout.tsx`: noindex metadata, no public header/footer
  - `src/app/admin/login/page.tsx`: brand panel (desktop) + form; already logged in → dashboard
  - `src/features/auth/components/login-form.tsx`: zod check in the browser, show/hide password, error box, loading state; full page load after login
  - `src/app/admin/(panel)/layout.tsx`: reads the session inside `<Suspense>` with `requireUser({ allowPasswordChange: true })` (no redirect loop for the account page), renders the shell
  - `src/app/admin/(panel)/page.tsx`: dashboard; calls `requireUser()` itself
  - `src/features/admin-shell/admin-nav.ts` (nav items as plain data; `ready: false` = "Soon", not linked), `server/nav.ts` (`navFor(user)` filters by permission/role on the server, `shellUser(user)`), `components/admin-shell.tsx` (sidebar, phone drawer, top bar, user menu with logout), `components/shell-skeleton.tsx`, `components/dashboard.tsx` (greeting in India time, counts of new and total enquiries the user may see, "being added" list)
- **Changed files:**
  - `src/proxy.ts`: `/admin` and `/admin/:path*` in the matcher; `adminGate` sends requests without the session cookie to `/admin/login/` (cookie check only, no database) and adds `X-Robots-Tag: noindex, nofollow`. Before this, `/admin/` was a 404.
  - `src/app/robots.ts`: `Disallow: /admin/`
  - `src/server/auth/session.ts`, `guards.ts`: take the cookie name and paths from `src/config/admin.ts`
  - `auth.service.ts`: logging in again from the same browser deletes its previous session row
  - `enquiry.service.ts`, `cabs.service.ts`: `enquiryCounts(user)`, `cabEnquiryCounts(user)`, which check the permission themselves
  - `src/ui/icons.tsx`: `LogoutIcon`, `MenuIcon`, `EyeIcon`, `EyeOffIcon`, `KeyIcon`
- **Database / env changes:** none left (test admin deleted).
- **Tested** on a production build (`next start` on port 3457) and the real database, with a test admin made by `npm run admin:create` (deleted after): no cookie → `/admin/` redirects to login; robots.txt and the noindex header; login API sets the cookie; empty form shows both field errors; wrong password shows "Wrong email or password." and clears the field; right password opens the dashboard with real counts; logged-in visit to the login page redirects to the dashboard; user menu; phone layout and drawer; logout returns to login and `/admin/` redirects again. Desktop and phone screenshots checked. Type check, lint and build pass.
- **Dev server note:** the owner's running `npm run dev` kept an old copy of `src/ui/icons.tsx` in memory, so `/admin/login/` gave a 500 there ("Element type is invalid", the new eye icons undefined). The compiled files are correct; restarting `npm run dev` fixes it.
- **Seen in the dev log, not caused by this work:** `/cab-search` reports `Date.now()` used while prerendering (Cache Components). To look at separately.
- **Left to do:** step 4, account page (change password, forced change on first login). "Account & password" in the user menu shows "Soon" until then; a user with `mustChangePassword` would land on a missing page.

### 2026-12-04: Fix: "`new Date()` while prerendering" on /admin after login
- **Status:** Done
- **Cause:** `partialPrefetching` renders pages ahead of time with the visitor's cookies available. The session read succeeded, so rendering reached code that uses the current time: the dashboard greeting (`new Date()`) and the session expiry check in `getSessionUser` (`expiresAt > new Date()`). Cache Components does not allow the current time in that ahead-of-time render, so `next dev` logged the error on every visit to `/admin/` (the page itself still loaded).
- **Fix:** `await connection()` (from `next/server`), which makes everything after it run at request time only:
  - `auth.service.ts` `getSessionUser`: right after reading the cookie, before the database lookup. Covers every page and API guard, and keeps live session checks out of any prerender.
  - `app/admin/(panel)/page.tsx`: before `new Date()` for the greeting.
- **Changed files:** `src/features/auth/server/auth.service.ts`, `src/app/admin/(panel)/page.tsx`
- **Database / env changes:** none (a temporary test staff user was created and deleted).
- **Tested** on the owner's `next dev` with the real database: reproduced the error after login, then after the fix: `/admin/` three times, logged-in `/admin/login/` (redirect), logged-out `/admin/login/`, and `requireUserApi` inside a route handler (200 with cookie, 401 without, via a temporary route, deleted). No new errors in the dev log. Type check, lint and build pass.
- **Same kind of problem:** `/cab-search` used `Date.now()` while prerendering. Fixed in the next entry.

### 2026-12-04: Fix: "`Date.now()` while prerendering" on /cab-search
- **Status:** Done
- **Cause:** same as the /admin fix above. The results read the clock (`clock()`) after `await searchParams`, assuming that made it request-time. With Partial Prefetching, Next.js also renders ahead of time with the search params available, so the clock was read in that render. `next dev` logged the error on every search (the page still worked).
- **Fix:** `await connection()` before `clock()` in `src/app/cab-search/page.tsx`. The default pickup, the lead-time and return checks, and the fares all run per request.
- **Checked for others:** no other server render reads the current time. `fields.tsx` and `date-picker.tsx` are client components; `bookableRange` runs only inside the zod schemas (API request time); the `rules.ts` defaults are only reached with `now` passed in from /cab-search.
- **Changed files:** `src/app/cab-search/page.tsx`
- **Database / env changes:** none
- **Tested** on `next dev`: reproduced the error, then after the fix 7 searches returned 200 with no new errors: no params (default pickup tomorrow 9 AM, "Please enter the pickup and drop locations."), outstation one way with and without a date, round trip, airport pickup, hourly (fares shown), and a past date ("Pickup must be at least 2 hours from now."). Type check, lint and build pass.

### 2026-12-04: Admin step 4: account page and forced password change
- **Status:** Done
- **How the forced change works:** a user with `mustChangePassword: true` (set when staff are created or reset with a temporary password, step 5) is sent to `/admin/account/` after login, and every other admin page redirects there (page guards) or answers 403 (API guards). The admin frame is locked: no sections in the sidebar, only a note. Saving a new password clears the flag, logs out the user's other browsers, and opens the dashboard.
- **New files:**
  - `src/app/api/admin/account/password/route.ts`: POST `{ currentPassword, newPassword, confirmPassword }` → `{ otherSessionsEnded, wasRequired, redirectTo }`. Uses `requireUserApi(request, { allowPasswordChange: true })` (checks Origin too).
  - `src/app/admin/(panel)/account/page.tsx`: banner when the change is required; details (name, email, role, what they can open, last login, password changed, account created, India time); the form.
  - `src/features/auth/components/change-password-form.tsx`: current (labelled "Temporary password" when required), new, and again; show/hide on each; live hints (12+ characters, no leading/trailing space, different from current) and "Passwords match"; hidden username field so password managers save it to the right account; after a required change → dashboard (full load), otherwise a success message and `router.refresh()` so the details update.
- **Changed files:**
  - `auth.service.ts`: `getAccountDetails(user)` (own record only)
  - `permissions.ts`: `describeAccess(user)` ("Enquiries · View and edit")
  - `app/admin/(panel)/layout.tsx` and `admin-shell.tsx`: `locked` mode (no nav, a note in the sidebar); header title "Account"; "Account & password" in the user menu is now a link
  - `dashboard.tsx`: removed "Changing your own password" from the coming-soon list
- **Database / env changes:** none (a temporary test staff user was created and deleted; the owner's admin was not touched).
- **Tested** on `next dev` with the real database:
  - API: temporary-password login → `redirectTo: /admin/account/`; `/admin/` redirects to the account page while locked; no cookie → 401; wrong temporary password → 422 on that field; same password again → 422; Origin from another site → 403; correct change → 200 `wasRequired: true`, the second browser is logged out (`otherSessionsEnded: 1`), the temporary password stops working; a later normal change → `wasRequired: false`.
  - Browser (desktop and phone): login with a temporary password lands on the locked account page (banner, locked sidebar, details); live hints and "Not the same yet."; mismatch → "The two new passwords don't match."; saving opens the dashboard, where a staff user with only enquiry access sees Dashboard and Enquiries only; account page from the user menu; normal change shows "Password changed." and the details show the new time (matches the database).
  - No new errors in the dev log. Type check, lint and build pass.
- **Left to do:** step 5, staff management (create staff with a temporary password, edit permissions, deactivate, reset password).

### 2026-12-04: Admin step 5 (backend): staff schema, service and API
- **Status:** Done; the Staff pages (UI) come next, when the owner says.
- **Approach:**
  - Temporary passwords are generated by the server (`generateTemporaryPassword()` in `password.ts`): 16 characters in 4 groups, e.g. `Kx7m-Qp3v-Hn9t-Bw2c`, no look-alike characters, about 92 bits. Returned once in the reply for the admin to pass on; only the hash is saved. The person must change it at first login (`mustChangePassword: true`).
  - `staff.schema.ts` (zod/mini, browser and server): create `{ name, email, role, permissions? }`, update `{ name?, role?, permissions?, active? }` (at least one; email can't change). Roles and permissions are checked for shape only; the service rejects anything not in `permissions.ts` (422 "Unknown permission").
  - `staff.service.ts`: `listStaff`, `getStaff`, `createStaff`, `updateStaff`, `resetStaffPassword`. Each takes the logged-in admin and checks the role itself. Safety rules: no changing your own role, deactivating yourself or resetting your own password here; the last active admin can't be demoted or deactivated (409); deactivating or resetting logs the person out everywhere; admins' permission lists are kept empty; staff permissions saved cleaned (Edit adds View). Duplicate email → 409 on the email field. Known gap: two admins demoting each other at the same instant could both succeed.
  - Replies use `StaffMember` (`staff.types.ts`): id, name, email, role, permissions, active, mustChangePassword, lastLoginAt, createdAt, isYou. No hash, no session details.
- **API (admin role only; changes also check Origin):**
  - `GET /api/admin/staff/`: list
  - `POST /api/admin/staff/`: add → 201 `{ staff, temporaryPassword }`
  - `GET /api/admin/staff/:id/`: one
  - `PATCH /api/admin/staff/:id/`: change name / role / permissions / active
  - `POST /api/admin/staff/:id/password/`: reset → `{ staff, temporaryPassword }`
  - `GET` list and one were added beyond the agreed plan, for Postman and the pages.
- **New files:** `src/features/staff/staff.schema.ts`, `src/features/staff/staff.types.ts`, `src/features/staff/server/staff.service.ts`, `src/app/api/admin/staff/route.ts`, `src/app/api/admin/staff/[id]/route.ts`, `src/app/api/admin/staff/[id]/password/route.ts`
- **Changed files:** `src/server/auth/password.ts` (`generateTemporaryPassword`)
- **Database / env changes:** none left. Test users (an admin, two staff) were created in `admin_users` and deleted with their sessions; the owner's admin was not touched. A scratch database `kajaawa_selftest` was created for one test and dropped.
- **Tested** on `next dev` and the real database: no cookie 401, staff caller 403; list has no hash and marks `isYou`; create: empty 422, unknown permission 422, valid 201 (email lower-cased, name trimmed, permissions cleaned, temp password format, must change), duplicate 409, other site 403; new staff logs in with the temp password and is sent to the account page; update: nothing 422, bad or unknown id 404, permissions, own role 403, deactivate self 403, rename self OK, staff→admin clears permissions, admin→staff with permissions, deactivate ends their session and blocks login, reactivate; reset: own 403, other → old session ended, old temp password refused, new one works and must change, staff caller 403. Last-admin rule tested by calling the service in the scratch database: demote or deactivate the only active admin → 409, rename allowed, with a second admin demotion allowed. Mongoose's deprecated `new: true` replaced with `returnDocument: "after"`. No errors in the dev log. Lint and build pass.
- **Left to do:** Staff pages: list (table), add (form + permission picker), edit (permissions, deactivate, reset password, show the temporary password once).

### 2026-12-04: Admin step 5 (pages): Staff list, add and edit
- **Status:** Done
- **Pages (admin role only; each calls `requireRole("admin")` inside `<Suspense>`):**
  - `/admin/staff/`: table on wide screens, cards on phones. Person (initials, name, email, "You" tag), role, what they can open, status (Active / Temporary password / Inactive), last login. Whole row opens the person. "Add staff" button.
  - `/admin/staff/new/`: name, email, role as two cards (Staff / Admin), permission picker. After saving, the temporary password is shown once with "Copy password" and "Copy login message" (login link, email, password), then "Open their page", "Add someone else", "Back to staff".
  - `/admin/staff/:id/`: header (name, email, added, last login, temporary-password note); the same form for editing (email read-only; only changed fields are sent; "Saved." and the page refreshes); account actions: Reset password and Deactivate (each asks in a dialog first), Reactivate. On your own page: role locked and actions replaced by a note pointing to the account page. Unknown id → 404 page.
- **New files:**
  - `src/app/admin/(panel)/staff/page.tsx`, `staff/new/page.tsx`, `staff/[id]/page.tsx`
  - `src/features/staff/components/staff-table.tsx` (server), `staff-form.tsx`, `permission-picker.tsx` (No access / View / Edit per section; sections passed from the server as plain data), `temporary-password.tsx`, `staff-actions.tsx` (Radix Dialog for confirmations)
  - `src/features/admin-shell/components/ui.ts` (shared class names: card, input, primary / secondary / danger buttons, error and success boxes, spinner) and `src/features/admin-shell/format.ts` (`formatDateTime`, `formatDate`, `initialsOf`, India time)
- **Changed files:** `admin-nav.ts` (Staff link on), `dashboard.tsx` and `app/admin/(panel)/page.tsx` (removed the staff item from "being added" and the unused `isAdmin` prop)
- **Fixed during testing:** the edit form had a `key` built from the saved data, so the refresh after saving remounted it and the "Saved." message vanished. Removed the key.
- **Database / env changes:** none left (test admin and test staff created and deleted with their sessions; the owner's admin was not touched).
- **Tested** in the browser on `next dev` with the real database: list (desktop and phone); add form: empty → "Enter a name." and "Enter a valid email address."; add with Enquiries Edit + Cab View → temporary password panel; their page shows the saved access; edit access and rename → "Saved." and new heading; reset → confirm dialog → new temporary password shown; deactivate → confirm → Inactive, Reactivate shown, reset disabled with a note; reactivate; list shows the new person ("Temporary password", "Never"); own page: role locked, actions replaced by a note; a non-admin who must change their password is sent from `/admin/staff/` to the account page and gets 403 from the API. No new errors in the dev log. Type check, lint and build pass.
- **Left to do:** step 6, enquiry and cab enquiry screens (lists, detail, status and notes).

### 2026-12-04: Admin step 6: enquiry and cab enquiry screens
- **Status:** Done
- **Pages** (each checks its permission inside `<Suspense>`):
  - `/admin/enquiries/` (needs `enquiries:view`) and `/admin/cab-enquiries/` (`cab_enquiries:view`): status tabs with counts (New, Contacted, Closed, All; New is the default), search (tour: name, email, phone, tour; cab: name, email, phone, pickup, drop, vehicle), 20 per page, newest first. Table on wide screens, cards on phones. Every filter is in the URL (`?status=&q=&page=`), plain links and a GET form, no JavaScript needed. Empty states, including "Clear the search".
  - `/admin/enquiries/:id/` and `/admin/cab-enquiries/:id/`: customer with Call / WhatsApp / Email buttons, trip details (tour or cab page linked), the message; a side panel with the status (New / Contacted / Closed) and a private team note (up to 2000 characters), "Last updated". Users with view only see them read-only. Unknown id → 404.
- **API** (changes check Origin):
  - `GET /api/admin/enquiries/?status=&q=&page=` → `{ items, total, page, pageCount, counts }`; `GET /api/admin/enquiries/:id/`; `PATCH /api/admin/enquiries/:id/` `{ status?, adminNote? }` (needs `enquiries:edit`; an empty note removes it)
  - The same three for `/api/admin/cab-enquiries/` with the `cab_enquiries` permissions.
- **New files:**
  - `src/features/enquiry/enquiry-admin.schema.ts` (statuses, labels, update schema, shared by tour and cab enquiries)
  - `src/server/utils/list-query.ts` (`parseListQuery`, `escapeRegex`, `PAGE_SIZE`, `Paged`) and `src/server/db/admin-list.ts` (`pagedAdminList`: filter, search, page, counts per status)
  - `src/features/cabs/cabs.types.ts` (`AdminCabEnquiry`); `AdminEnquiry` added to `enquiry.types.ts`
  - `src/features/admin-shell/components/list-controls.tsx` (StatusTabs, SearchBox, Pagination, EmptyList); `formatIsoDay` in `format.ts`
  - `src/features/enquiry/components/status-pill.tsx`, `contact-actions.tsx`, `enquiry-status-editor.tsx`
  - Pages: `app/admin/(panel)/enquiries/page.tsx`, `enquiries/[id]/page.tsx`, `cab-enquiries/page.tsx`, `cab-enquiries/[id]/page.tsx`
  - API: `app/api/admin/enquiries/route.ts`, `enquiries/[id]/route.ts`, `cab-enquiries/route.ts`, `cab-enquiries/[id]/route.ts`
- **Changed files:** `enquiry.service.ts` (`listEnquiries`, `getEnquiry`, `updateEnquiry`), `cabs.service.ts` (`listCabEnquiries`, `getCabEnquiry`, `updateCabEnquiry`); each checks the permission itself. `admin-nav.ts` (both links on), `dashboard.tsx` (cards link to the lists; removed from "being added").
- **Database / env changes:** none. Test users and 2 test enquiries of each kind were created and deleted; the existing 5 enquiries and 4 cab enquiries were not changed (all still New, no notes).
- **Tested:**
  - API on `next dev`: no cookie 401; search (and regex characters), bad status/page fall back; one enquiry; bad id 404; empty PATCH 422; bad status 422; status + note (trimmed), clearing the note; other site 403; staff with view only → 403 on PATCH; staff with cab edit → can change a cab enquiry.
  - Pages on a production build (`next start` on 3457), because the owner's dev server kept old copies of the two service files ("listEnquiries is not a function" on pages only; restart `npm run dev`): both lists and both detail pages, search, unknown id 404, view-only staff sees the read-only panel. Browser: enquiry list (desktop and phone), detail page, changing status to Closed with a note → "Saved.", heading and "Last updated" refresh; cab list.
  - Type check, lint and build pass.
- **Noticed:** `admin_users` has a second account (staff, created 4 Dec 3:20 pm IST), not made by these tests: presumably added by the owner from the Staff page. Left as it is.
- **Left to do:** step 7, audit log (who changed which enquiry, staff member or password, and when).

### 2026-12-04: Admin step 7: audit log
- **Status:** Done. The admin foundation (steps 1–7) is complete.
- **What is recorded** (`audit_log`, one row per change, never edited): who (id, name and email at the time), when, what (`enquiry.update`, `cab_enquiry.update`, `staff.create`, `staff.update`, `staff.password_reset`, `account.password_change`), which record (type, id, label), and the changed fields with before/after (long notes cut at 500 characters). Saving with nothing different adds no row. Passwords, hashes and temporary passwords are never stored (checked). Logins are not recorded (`lastLoginAt` covers them).
- **How:** each service reads the record before saving, saves, then calls `recordAudit()` with `diffFields()`. `recordAudit` never throws: a failure is logged as `[audit]` and the user's change still stands (a transaction would close that gap; not needed yet).
- **Screens:**
  - `/admin/activity/` (admins only; sidebar "Activity"): every change, newest first, tabs All / Enquiries / Cab enquiries / Staff with counts, 20 per page, link to each record.
  - "History" card on each enquiry, cab enquiry and staff page (last 30 changes of that record; same permission as the page).
  - Sentences such as "Asha updated Priya's enquiry · Status: New → Contacted · Team note added: “…”", "deactivated Neha", "Access: Cab enquiries (view) → Cab enquiries (edit)".
- **New files:** `src/features/audit/audit.types.ts`, `audit-format.ts`, `server/audit.model.ts` (indexes: at; target.type+at; target.type+target.id+at; actor.id+at), `server/audit.service.ts` (`recordAudit`, `diffFields`, `listAudit`, `auditFor`), `components/audit-timeline.tsx`, `components/history-panel.tsx`, `src/app/admin/(panel)/activity/page.tsx`
- **Changed files:** `enquiry.service.ts`, `cabs.service.ts`, `staff.service.ts`, `auth.service.ts` (record changes); the three detail pages (History card); `src/config/admin.ts` (`ADMIN_PATHS.activity`), `admin-nav.ts`, `server/nav.ts` (admin only), `admin-shell.tsx` (Activity link, clock icon)
- **Database / env changes:** `audit_log` collection with 4 indexes. Empty now: test entries, users and enquiries were deleted.
- **Tested** on a production build (`next start` on 3457) with the real database: 10 changes through the API by a test admin and a test staff member gave exactly 9 rows (the repeated save gave none) with correct actors, targets and before/after values, and no secrets; Activity page and tab counts; History cards on enquiry, cab enquiry and staff pages; a staff user is sent from `/admin/activity/` to the dashboard and has no Activity link. Wording checked offline. Type check, lint and build pass.
- **Left to do (later, not in the foundation):** password-reset email, two-factor login, a retention rule for old audit rows if the log grows large, recording logins if wanted.

### 2026-12-04: Content in MongoDB, experiences step 1: website reads MongoDB, import script, admin API
- **Status:** Done. The admin screens (list and edit form) are step 2.
- **Decision (owner, 4 Dec):** the owner's MongoDB is a test database. The JSON files in `src/content` stay in the repo as the source of the content; `npm run content:import` copies them into whichever database `MONGODB_URI` points at. At launch: point it at the client's database, run the import once, run `npm run admin:create`. Test data (enquiries, staff, sessions, audit log) never moves.
- **Approach:**
  - `experiences` collection: `slug` (unique, fixed once created), `status` (`published` / `draft`), `content` (the whole experience as `experienceSchema` describes it, minus the slug), `updatedBy`, timestamps. Zod checks `content` on every save, in the import and on every read; Mongoose only the outer fields. Only published experiences reach the website.
  - Website reads (`getExperience`, `listLiveExperienceSlugs`, `getExperienceCards`) use `"use cache"` with `cacheLife("hours")` and the tag `experiences`. Every admin save or publish/unpublish calls `revalidateTag("experiences", { expire: 0 })`, so pages change on the next visit with no rebuild. Changes made outside the admin (the import) show within an hour, or after a restart.
  - `generateStaticParams` reads the published slugs from MongoDB, so **the build now needs the database**. Experiences published after a build render on their first visit.
  - The proxy still never touches the database: it asks the app's own `GET /api/content/live-slugs/` (public; lists published slugs only) and keeps the answer 15 s. A request waits for a fresh list only when the old one would say "not found", so a newly published page never gets a false 404. An unpublished page may pass the proxy for up to 15 s; the page itself answers 404 meanwhile. If the list can't be read, the proxy lets the request through and the page decides.
  - Any `/experiences/<slug>/` counts as served in `served-paths.ts` (the old site never had any); the sitemap still leaves experiences out.
  - Destination listings that point at an unpublished experience are left out when the hub is read (they used to be checked against a fixed slug list in the schema).
  - Admin saves send the whole experience plus the `version` they started from; a save after someone else's is refused (409) instead of overwriting it. Validation errors come back per field path, e.g. `packages.0.priceOptions.1.price`. Publishing re-checks the data first.
- **API** (needs the new `experiences:view` / `experiences:edit` permissions; changes check Origin):
  - `GET /api/admin/experiences/?status=published|draft|all&q=&page=` → rows `{ id, slug, title, location, status, packageCount, fromPrice, updatedAt, updatedBy }` with counts
  - `POST /api/admin/experiences/` `{ experience }` → new draft (duplicate slug → 422 on `slug`)
  - `GET /api/admin/experiences/:id/` → `{ id, slug, status, experience, version, … }`; `PUT` `{ experience, version }` → saves (422 / 409)
  - `PATCH /api/admin/experiences/:id/status/` `{ status }` → publish / unpublish
  - Body limit 512 KB on POST and PUT.
- **Audit:** `experience.create` and `experience.update`, target type `experience` (by record id). One change per top-level field: text shows before → after, lists show their size, other edits show "edited". Sentences: "published / unpublished / edited the experience …". Activity page has an Experiences tab.
- **New files:** `src/features/experiences/server/experiences.model.ts`, `server/experiences.service.ts`, `experiences-admin.schema.ts`, `experiences-admin.types.ts`; `src/app/api/admin/experiences/route.ts`, `[id]/route.ts`, `[id]/status/route.ts`; `src/app/api/content/live-slugs/route.ts`; `src/server/content/live-slugs.ts`; `scripts/import-content.ts` (`npm run content:import`, `-- --dry-run`, `-- --only experiences`; matches by slug, adds new as published, overwrites changed content, keeps status, never deletes)
- **Changed files:** `src/features/experiences/pricing.ts` (`fromPrice`, `toCard`, `FromPrice` moved here from the old loader); `price-ticket.tsx`, `selection-summary.tsx` (type import); `src/app/experiences/[slug]/page.tsx` (reads the service); `src/content/experiences/slugs.ts` (only `experiencePath`, `isExperiencePath` now); `src/content/destinations/schema.ts` and `index.ts` (listing check above); `src/content/served-paths.ts`; `src/proxy.ts` (async, asks for live experience slugs); `src/server/auth/permissions.ts` (Experiences section); `audit.types.ts`, `audit-format.ts`, `audit.service.ts`, `audit-timeline.tsx`, `activity/page.tsx`; `src/config/admin.ts` (`ADMIN_PATHS.experiences`); `package.json` (`content:import`). Removed `src/content/experiences/index.ts` (replaced by the service).
- **Database / env changes:** `experiences` collection with 3 experiences imported from the JSON (all published), indexes on `slug` (unique) and `status + createdAt`. No env changes, but `next build` now needs `MONGODB_URI`.
- **Tested** (test database, owner's `next dev`, temporary staff user with experiences edit, deleted afterwards with its session):
  - Import: dry run, real run (3 added), second run (3 unchanged); after test edits it restored the changed one.
  - Website: experience page 200 from MongoDB; unknown slug 404; Meghalaya hub and Things to Do pages; live-slugs route.
  - API: list and counts; one record; invalid save → 422 with field paths; save → the public page showed the new title and price on the next visit; same version again → 409; unpublish → page 404 at once, listing gone from the Meghalaya Things to Do page; republish → 200 on the first visit and listing back; duplicate slug → 422; new draft → 201 and its public URL 404; bad status → 422; other website → 403; no login → 401.
  - Audit: the owner's running dev server still had the old audit model (no `experience` actions), so those test saves weren't recorded there. Checked separately with the new model: entries saved, History reads them, sentences correct; test entries deleted.
  - Type check, lint, production build pass (the three experiences prerendered from MongoDB).
- **Restart `npm run dev`** before using this: the running server keeps the old audit model, and a page edited by the tests may show cached test text until then.
- **Left to do:** step 2, admin screens: `/admin/experiences/` list, edit form (sections for basics and SEO, gallery, facts, overview lists, packages with price options, itinerary days and stops, hotels, reviews, FAQs, links), publish/unpublish, History card, sidebar link. Later: changing a slug (with a redirect), deleting.

### 2026-12-04: Content in MongoDB, experiences step 2: admin list and edit screens
- **Status:** Done. Experiences can be listed, added, edited, published and unpublished from the admin.
- **Screens:**
  - `/admin/experiences/` (needs `experiences:view`; sidebar "Experiences"): tabs All / Published / Draft with counts, search (title, place, address), 20 per page; title, place, number of packages, "from" price, last saved and by whom, status. Table on wide screens, cards on phones. "Add experience" only for `experiences:edit`.
  - `/admin/experiences/:id/`: the whole experience in 11 sections (Basics, Search engines, Photos, Key facts, Overview, What's included, Good to know, Packages and prices, Rating and reviews, FAQs, Related and links), with a section menu that counts problems per section. Packages hold their prices, day plan (days → stops) and stays; every list can add, remove (asks first) and reorder; items fold open and closed. A bar under the header stays in view: status, "Unsaved changes", View on site, Publish / Unpublish (only with nothing unsaved), Save. History card at the bottom. View-only users see everything locked, with no buttons.
  - `/admin/experiences/new/` (needs `experiences:edit`): the same form with the address (slug) field; "Add as draft" opens the new record's page.
- **How it behaves:** checked in the browser with the same zod schema before sending; errors appear on each field, in a list at the top (click one to jump to it, closed items open), and per section. Messages are plain words ("Required.", "Enter a number.", "Use the format YYYY-MM-DD…"). Leaving the tab with unsaved changes asks first (closing or reloading; links inside the admin don't ask). A save refused because someone else saved first offers a reload. Photos are edited as an address plus description, with a preview; uploading is for later.
- **New files:** `src/features/admin-shell/components/form-kit.tsx` (path-based fields for big forms: Text, LongText, NumberField, Select, Toggle, Lines, List, Optional, ImageFields, Row; reusable for tours, destinations and pages), `src/features/experiences/components/editor/experience-editor.tsx`, `editor/blanks.ts`, `components/experience-status-pill.tsx`; pages `app/admin/(panel)/experiences/page.tsx`, `[id]/page.tsx`, `new/page.tsx`
- **Changed files:** `experiences.service.ts` (`experienceOptions` for the "related" hint), `experiences-admin.schema.ts` (plain error messages), `src/content/experiences/schema.ts` (plain wording of the guests check), `admin-nav.ts`, `server/nav.ts`, `admin-shell.tsx` (Experiences link, flag icon), `dashboard.tsx` ("Being added" now lists the next content types)
- **Database / env changes:** none. A test experience, two test staff users (edit / view only), their sessions and audit entries were created and deleted; the import restored the one experience that was edited.
- **Tested** on a production build (`next start` on 3457) with the test database, in the browser: list; edit a price → saved, the public page showed ₹1,950 at once; empty title and a bad group size → field errors, summary, section counts, jump opens the right item; add a new experience → draft → publish → its public page 200 at once (not in the build) → edit → History shows added / published / edited with the changes; view-only user: no Add button, locked form, `/new/` sends them to the dashboard; phone width: no sideways scroll. Type check, lint and build pass.
- **Left to do:** destinations next (same pattern, reusing `form-kit.tsx`). Later for experiences: changing a slug with a redirect, deleting, photo uploads.

### 2026-12-04: UI fixes: editor menu, own confirm popups, scrollbar, enquiry popup
- **Status:** Done (owner's feedback on the experience form).
- **Changes:**
  - Experience editor: the section menu on the left highlights the section on screen as you scroll (green bar, white background); the last section highlights at the bottom of the page.
  - Our own "Are you sure?" popup replaces the browser's: removing a list item, and leaving the page with unsaved changes through any link inside the site ("Leave" / "Keep editing"). Closing the tab or reloading still shows the browser's own warning: browsers allow nothing else there.
  - Remove / move buttons on list items are named after the item ("Remove “Private car”") for screen readers.
  - Whole site: no page scrollbar (the page still scrolls by wheel, trackpad, touch and keys). Smaller scrolling areas keep a thin, faint bar.
  - Enquiry popup ("Request to book" / "Send Enquiry"): tighter spacing so the whole form and Send fit on a laptop screen (1366×657: card 457 px) and a 375×812 phone; on shorter screens the card scrolls inside and the Send row stays pinned at its bottom. The form on normal pages is unchanged.
- **New files:** `src/features/admin-shell/components/confirm-dialog.tsx` (`ConfirmProvider`, `useConfirm`)
- **Changed files:** `form-kit.tsx`, `experience-editor.tsx`, `src/app/globals.css`, `enquiry-form.tsx` (`compact`), `enquiry-section.tsx`, `enquiry-dialog.tsx`
- **Database / env changes:** none (a temporary test user was created and deleted; no content was changed).
- **Tested** in the browser on `next dev`: menu follows the scroll; remove popup and cancel; leave popup then Leave goes to the dashboard; page has no scrollbar; enquiry popup at 1366×657, 375×812 and 375×600 (Send visible in all). Type check and lint pass.
