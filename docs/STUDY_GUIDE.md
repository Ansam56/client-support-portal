# Study Guide: Client Support Portal

This guide explains how the project works in simple terms, so you can present it with confidence.
Each section says **what** a part does, **how** it works in this code, and **how it compares to
Laravel**. At the end: a 2-minute pitch, a demo script and the 20 most likely interview questions.

---

## 1. The project in one paragraph

A support ticket system with three roles. **Customers** register, open tickets and reply. **Agents**
see every ticket, filter them, change status and priority, take tickets and write internal notes the
customer never sees. **Admins** can do everything agents can, plus create staff accounts, assign
tickets to anyone and delete tickets. The API is **Node.js + Express + TypeScript + PostgreSQL**; the
UI is **React + Redux Toolkit**. An AI feature summarises tickets, drafts replies and suggests a
priority, using Claude when an API key is set and simple rules otherwise.

---

## 2. Architecture

```
 Browser (React SPA)
   │  Redux store: auth slice + RTK Query cache
   │  fetch /api/...  with  Authorization: Bearer <JWT>
   ▼
 nginx (Docker)  or  Vite dev proxy (local)      ← same origin, so no CORS problems
   │  /api/*  →  Express
   ▼
 Express app  (server/src/app.ts)
   helmet → cors → express.json
   → routes  →  requireAuth / requireRole  →  controller
                                               │ validate with Zod
                                               ▼
                                             service      (business rules: who can do what)
                                               │
                                               ▼
                                             repository   (SQL with $1, $2 parameters)
                                               │
   errorHandler  ◄── any thrown error          ▼
                                           PostgreSQL 16
   AI service ──► Claude API (if ANTHROPIC_API_KEY)  or  rule-based fallback
```

**Layers on the server** (each feature in `server/src/modules/<feature>/`):

| Layer | File | Job | Laravel equivalent |
|---|---|---|---|
| Routes | `*.routes.ts` | URL + HTTP method + middleware → controller function | `routes/api.php` |
| Controller | `*.controller.ts` | Validate input, call service, send JSON | Controller |
| Schemas | `*.schemas.ts` | Zod validation rules | Form Request `rules()` |
| Service | `*.service.ts` | Business rules and permissions | Service class / Policy |
| Repository | `*.repository.ts` | The only place with SQL | Eloquent model / Query Builder |

Why layers? Each piece has one job, so it's easy to test and change. You could swap PostgreSQL
queries without touching controllers, or reuse a service from a script (the seed script reuses
`createUser`).

---

## 3. Folder structure (what to point at in the interview)

```
server/
  migrations/0001_create_users.sql ...   schema as plain SQL files
  src/app.ts                             createApp(): middleware, routes, error handler
  src/server.ts                          app.listen() + graceful shutdown
  src/config/env.ts                      validates environment variables at startup
  src/db/pool.ts                         one shared PostgreSQL connection pool
  src/db/migrator.ts                     tiny migration runner (like artisan migrate)
  src/middleware/auth.ts                 requireAuth, requireRole
  src/middleware/errorHandler.ts         central error handler + 404
  src/modules/{auth,users,tickets,comments,stats,ai}/
  src/utils/{AppError,jwt,password}.ts
  tests/*.test.ts                        integration tests with Supertest
client/
  src/app/store.ts                       Redux store
  src/services/api.ts                    RTK Query endpoints → generated hooks
  src/features/auth/authSlice.ts         logged-in user + token (saved to localStorage)
  src/components/RequireAuth.tsx         route guard by role
  src/pages/*.tsx                        screens
```

---

## 4. Life of a request (great to explain step by step)

Example: an agent changes a ticket's status. `PATCH /api/tickets/7` with body `{ "status": "resolved" }`.

1. **Global middleware** in `app.ts`: `helmet` adds security headers, `cors` checks the origin,
   `express.json()` parses the body into `req.body`.
2. **Router**: `app.use('/api/tickets', ticketsRouter)` → `ticketsRouter.patch('/:id', ...)`.
3. **`requireAuth`** reads `Authorization: Bearer <token>`, verifies the JWT signature and expiry,
   loads the user from the database and puts it on `req.user`.
4. **Controller** `update`: `idParamSchema.parse(req.params)` turns `"7"` into the number `7`;
   `updateTicketSchema.parse(req.body)` validates the body. Invalid input throws a `ZodError`.
5. **Service** `updateTicketForUser`: loads the ticket (404 if a customer asks for someone else's),
   checks the role rules (customers can't change status, agents can only assign themselves).
6. **Repository** `updateTicket`: builds `UPDATE tickets SET status = $1, resolved_at = ... WHERE id = $2`
   with parameters, and keeps `resolved_at` in sync.
7. **Response**: `res.json({ ticket })`.
8. **If anything throws** (ZodError, AppError, database error), Express 5 sends it to
   **`errorHandler`**, which turns it into the right status code and the standard JSON error.

---

## 5. Authentication and JWT

**Register** (`POST /api/auth/register`): validate → hash the password with **bcrypt** → insert
the user with role `customer` (always: the role is never taken from the request) → return
`{ user, token }`.

**Login** (`POST /api/auth/login`): find the user by email (case-insensitive) → `bcrypt.compare` →
sign a JWT. A wrong password and an unknown email return the **same 401 message**, and we still run
bcrypt for unknown emails, so attackers can't tell which emails exist (no "user enumeration").

**What is a JWT?** A string with three parts, `header.payload.signature`, encoded in base64url.
- The payload here is `{ sub: "12", role: "agent", iat, exp }`.
- It is **signed, not encrypted**: anyone can read it, but only the server (which knows
  `JWT_SECRET`) can create a valid signature. Changing the payload breaks the signature.
- `exp` makes it expire (`JWT_EXPIRES_IN=1d`).
- We pin `algorithms: ['HS256']` when verifying, so a forged token can't switch algorithms.

**On every request** `requireAuth` verifies the token, then **loads the user from the database**.
This adds one small query, but a deleted user or changed role takes effect immediately. A purely
stateless JWT check is faster but can't revoke access until the token expires. Being able to
explain this trade-off is a strong interview answer.

**Where does the client keep the token?** In Redux, saved to `localStorage`, sent as a Bearer
header. Trade-off: `localStorage` is readable by JavaScript, so an XSS bug could steal it. The
alternative is an `httpOnly` cookie (JavaScript can't read it), which then needs CSRF protection.
For an API + SPA, Bearer tokens are simple and common; React escapes output by default, which
reduces XSS risk.

**Laravel comparison:** Sanctum issues *database* tokens (revocable by deleting the row); we
use *self-contained* JWTs. `Hash::make` / `Hash::check` ≈ `bcrypt.hash` / `bcrypt.compare`.
`auth:sanctum` middleware ≈ `requireAuth`, and `$request->user()` ≈ `req.user`.

---

## 6. Middleware

Express middleware is a function `(req, res, next)`. It can read or change the request, end the
response, or call `next()` to continue. Order matters: they run top to bottom as registered.

- `helmet()` sets security headers.
- `cors({ origin })` lets only our frontend origin call the API from a browser.
- `express.json({ limit: '100kb' })` parses JSON bodies.
- `requireAuth`, `requireRole(...)` handle auth (section 7).
- `notFoundHandler` runs if no route matched.
- `errorHandler` takes **4 arguments** `(err, req, res, next)`. That's how Express knows it is
  the error handler.

**Express 5 detail:** if an `async` handler throws or rejects, Express 5 automatically passes
the error to the error handler. In Express 4 you needed `try/catch` + `next(err)` or a wrapper
like `express-async-handler`.

**Laravel comparison:** the same idea as Laravel middleware (`handle($request, Closure $next)`),
with `next()` playing the role of `$next($request)`. Route groups with middleware ≈
`router.use(requireAuth, requireRole('admin'))`.

---

## 7. RBAC (role-based access control)

Authorization is checked at **three levels**:

1. **Route level**: `requireRole('admin')` on `/api/users`, `requireRole('customer')` for creating
   tickets, `requireRole('agent', 'admin')` for stats and AI tools.
2. **Data level** (in services): customers only get their own tickets. The repository is called
   with `customerId: user.id` **no matter what filters they send**. A customer asking for another
   customer's ticket gets **404, not 403**, so they can't even learn it exists.
3. **Field and action level**: customers can edit only title and description; only staff can add
   internal notes; agents can assign tickets only to themselves; admins can assign anyone on the
   team (the service also checks the assignee is staff).

Internal notes are filtered **in SQL** (`WHERE ... AND ($2 OR is_internal = false)`), so they
never leave the database for a customer.

The **frontend also hides** pages and buttons by role (`RequireAuth roles={[...]}`), but that's
only for user experience. **The server is the real guard**: never trust the client.

**Laravel comparison:** Gates and Policies (`$this->authorize('update', $ticket)`). Our service
functions are effectively hand-written policies.

---

## 8. Database

- **PostgreSQL 16**, accessed with **`pg`** (node-postgres) and plain SQL. No ORM, so every query
  is visible and easy to explain.
- **Connection pool** (`db/pool.ts`): keeps up to 10 connections open and reuses them. Opening
  a connection per request would be slow.
- **Parameterised queries**: `pool.query('SELECT ... WHERE id = $1', [id])`. Values travel
  separately from the SQL text, so **SQL injection is impossible** through values. For things that
  can't be parameters (like `ORDER BY` columns), we use a **whitelist** (`SORTS` map) so user input
  never reaches the SQL string.
- **Migrations** (`server/migrations/*.sql` + `db/migrator.ts`): a `schema_migrations` table
  records which files ran; pending files run in name order, **each in a transaction** (all or
  nothing), under a **PostgreSQL advisory lock**, so two servers starting together can't both run them.

**Schema decisions worth mentioning:**

| Decision | Why |
|---|---|
| `CHECK (status IN (...))`, `CHECK (role IN (...))` | Invalid values are impossible, even from a bug or manual SQL |
| Unique index on `lower(email)` | `Ana@x.com` and `ana@x.com` can't both register, even in a race |
| `customer_id ... ON DELETE RESTRICT` | Can't delete a customer who has ticket history |
| `assignee_id ... ON DELETE SET NULL` | Deleting an agent just unassigns their tickets |
| `comments.ticket_id ... ON DELETE CASCADE` | Deleting a ticket deletes its comments |
| `updated_at` trigger | Always correct, however the row is updated |
| `resolved_at` column | Needed for average resolution time; set and cleared with status changes |
| Indexes on `customer_id`, `assignee_id`, `status`, `priority`, `created_at` | Match the queries the app runs |

**Pagination** runs two queries in parallel (`Promise.all`): one page of rows
(`LIMIT/OFFSET`) and a `count(*)` for the total. **Search** uses `ILIKE '%term%'` on title and
description, with `%` and `_` escaped so they're matched literally.

**Stats** are computed by the database: `GROUP BY status`, `count(*) FILTER (WHERE ...)`, and
`avg(resolved_at - created_at)` converted to hours.

**Laravel comparison:** migrations ≈ `php artisan migrate` (we write SQL instead of
`Schema::create`). The pool ≈ Laravel's DB connection. `$1` parameters ≈ Eloquent/Query Builder
bindings. `json_build_object` in SQL ≈ eager loading the `customer` / `assignee` relations.

---

## 9. Validation (Zod)

Zod schemas describe the expected input; `.parse()` returns **clean, typed data** or throws.

```ts
export const createTicketSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(5000),
  priority: z.enum(PRIORITIES).optional(),
});
const input = createTicketSchema.parse(req.body);   // input is fully typed
```

- **Unknown fields are removed**, so a customer sending `"role": "admin"` stays a customer (mass-assignment protection, like `$fillable`).
- Query strings are text, so we use `z.coerce.number()` for `page` and `pageSize`.
- The same library validates **environment variables** at startup (`config/env.ts`): if
  `JWT_SECRET` is too short or `DATABASE_URL` is missing, the app refuses to start and says why.
  This is the "fail fast" approach.
- Zod types double as TypeScript types (`z.infer<typeof schema>`): one source of truth.

**Laravel comparison:** Form Requests / `$request->validate([...])`. Laravel answers with **422**;
we chose **400** with `details` per field.

---

## 10. Error handling

- `AppError` (`utils/AppError.ts`) is an error with an HTTP status: `AppError.notFound('Ticket not found')`,
  `AppError.forbidden()`, `AppError.conflict(...)`. Services just `throw` it.
- `errorHandler` maps every error to **one consistent JSON shape**:
  `{ "error": { "message": "...", "details": ... } }`
  - `ZodError` → 400 with field errors
  - `AppError` → its status code
  - malformed JSON → 400
  - anything else → **500 "Internal server error"**. It's logged on the server, but internals
    (stack traces, SQL, secrets) are **never** sent to the client. A test checks this.
- PostgreSQL errors are recognised by their **error code**: `23505` (unique violation) becomes
  **409 "Email is already registered"**.

**Laravel comparison:** the exception handler (`bootstrap/app.php` → `withExceptions`),
`abort(404)`, `ValidationException`, `ModelNotFoundException → 404`.

---

## 11. Tests (Vitest + Supertest)

- **76 tests** across 8 files: schema rules, auth, RBAC, tickets (filters, search, pagination,
  assignment, internal notes), stats, AI.
- **Integration tests hit a real PostgreSQL test database**, not mocks, so they catch SQL and
  constraint bugs.
- `createApp()` builds the app **without** listening on a port; Supertest sends requests to it in memory:
  ```ts
  const res = await request(app).get('/api/tickets').set(bearer(agent.token));
  expect(res.status).toBe(200);
  ```
- `tests/globalSetup.ts` creates and migrates the test DB before all tests (works in CI too).
- `beforeEach(resetDb)` runs `TRUNCATE ... RESTART IDENTITY CASCADE`, so each test starts clean.
- Test files run one at a time (`fileParallelism: false`) because they share one database.
- `BCRYPT_ROUNDS=4` in tests keeps hashing fast; `ANTHROPIC_API_KEY=''` forces the AI fallback.
- The Claude path is tested by **mocking** the Claude module with `vi.mock`, including "Claude
  fails → falls back to rules".

**Laravel comparison:** `RefreshDatabase` ≈ `resetDb`; `$this->actingAs($user)->getJson(...)` ≈
`request(app).get(...).set(bearer(token))`; `Http::fake()` / mocking ≈ `vi.mock`.

---

## 12. AI feature

**Three features:** ticket **summary**, **suggested reply** and **priority suggestion** (automatically
when a ticket is created, and on demand in the new-ticket form).

**Strategy pattern with fallback** (`modules/ai/ai.service.ts`):
```
API key set?  ── yes ──► call Claude ──► success → { ..., source: 'ai' }
     │                         └── error/timeout/refusal ──► rules → { ..., source: 'rules' }
     └── no ──► rules → { ..., source: 'rules' }
```
Callers always get an answer, and the UI shows an **AI** or **Rules** badge.

**Claude call** (`ai.claude.ts`), using the official `@anthropic-ai/sdk`:
- **Structured outputs**: we pass a **Zod schema** as the required output format
  (`betaZodOutputFormat`), and `messages.parse()` returns typed, validated JSON (`parsed_output`).
  There's no fragile "please answer in JSON" plus `JSON.parse` on free text.
- `effort: 'low'`: these are simple tasks, so this keeps them fast and cheap.
- 30-second timeout and 1 retry: the user is waiting, and the fallback covers failures.
- **Server-side fallbacks** (`fallbacks: 'default'`): if the model declines a request on policy
  grounds, the API retries on another model inside the same call.
- We check `stop_reason === 'end_turn'` before trusting the output.
- **Prompt-injection defence**: ticket text is customer-written, so it goes inside `<ticket>` tags
  and the system prompt says to treat it as data only. The AI also never *acts*; it only suggests, and
  an agent reviews the reply before sending.

**Rules** (`ai.rules.ts`): keyword lists (e.g. "outage", "security" → urgent; "payment",
"error" → high; "question", "how do I" → low), a summary built from the description and
conversation stats, and reply templates by status. They're predictable and testable, and they
work offline.

**Privacy note:** ticket content is sent to the Anthropic API only when a key is configured.

---

## 13. Frontend and Redux

- **Vite** is the dev server and bundler. In dev it **proxies `/api` to Express**, so the browser
  sees one origin.
- **React Router** has nested routes. `RequireAuth` wraps protected routes and redirects to `/login`
  (or to `/tickets` if the role isn't allowed). `Layout` holds the nav and an `<Outlet />`.
- **Redux Toolkit store** (`app/store.ts`) holds two parts:
  1. **`auth` slice**: `{ token, user }` with actions `loggedIn`, `userRefreshed` and `loggedOut`,
     persisted to `localStorage`. Reducers look like they "mutate" state, but **Immer** makes
     immutable updates behind the scenes.
  2. **RTK Query cache** (`services/api.ts`): every endpoint is declared once. RTK Query **generates
     hooks** like `useGetTicketsQuery(filters)` and `useUpdateTicketMutation()`, and handles loading
     and error states, caching and deduplication.
- **Cache invalidation with tags**: queries *provide* tags (`Ticket:7`, `Ticket:LIST`, `Stats`),
  mutations *invalidate* them. After `updateTicket`, RTK Query automatically refetches that ticket,
  the list and the stats. No manual "reload the list" code.
- **401 handling**: a custom `baseQuery` logs the user out on any 401 (expired token) and clears the cache.
- **Filters live in the URL** (`?status=open&page=2`), so they're shareable and work with the back button.
  The search box is **debounced** (300 ms).
- **Responsive design**: CSS grid; the ticket table turns into stacked cards on phones.

Why Redux Toolkit + RTK Query instead of plain `useEffect` + `fetch`? You get one place for all API
calls, caching, automatic refetch after changes, consistent loading and error handling, and much
less boilerplate than classic Redux.

**Laravel comparison:** a Blade or Livewire app renders on the server. Here the server is a
**pure JSON API** and React renders in the browser (SPA), like Laravel + Inertia/React or Laravel
as an API with Sanctum.

---

## 14. Docker and CI

- **Server image** (multi-stage): stage 1 installs all deps and compiles TypeScript; stage 2 copies
  only `dist/` + production deps (smaller and safer), runs as the non-root `node` user, has a
  `HEALTHCHECK` on `/api/health`, and its entrypoint **runs migrations before starting**.
- **Client image**: builds with Vite, then serves static files with **nginx**, which also proxies
  `/api` to the server container and falls back to `index.html` for client-side routes.
- **docker-compose**: `db` (postgres:16) → `server` (waits for db healthy) → `client` (waits for
  server healthy). Open http://localhost:8080.
- **GitHub Actions** (`.github/workflows/ci.yml`) on every push: server typecheck + tests against
  a **Postgres service container**, client typecheck + build, then `docker compose build`.

---

## 15. Laravel ↔ Node.js cheat sheet

| Laravel | This project |
|---|---|
| `composer.json` | `package.json` |
| `php artisan serve` | `npm run dev` (`tsx watch`) |
| `routes/api.php` | `modules/*/**.routes.ts` + `app.use('/api/...')` |
| Middleware (`handle($request, $next)`) | `(req, res, next) => {}` |
| Form Request / `validate()` | Zod schema `.parse()` |
| Controller | `*.controller.ts` |
| Policy / Gate | Service-level checks + `requireRole` |
| Eloquent / Query Builder | Repository with `pg` and SQL |
| Migrations | `migrations/*.sql` + `npm run db:migrate` |
| Seeder | `npm run db:seed` |
| `.env` + `config()` | `.env` + `config/env.ts` (validated) |
| Exception Handler | `middleware/errorHandler.ts` |
| `abort(404)` | `throw AppError.notFound()` |
| Sanctum | JWT (`jsonwebtoken`) + `requireAuth` |
| `Hash::make` | `bcrypt.hash` |
| PHPUnit + `RefreshDatabase` | Vitest + Supertest + `resetDb()` |
| Request lifecycle (one process per request with PHP-FPM) | **One long-running process, event loop** |

The last row is the biggest conceptual difference (section 16).

---

## 16. Node.js concepts you should be able to explain

- **Event loop and non-blocking I/O**: Node runs your JavaScript on **one thread**. When code
  waits for I/O (a database query, an HTTP call), Node doesn't block; it registers a callback and
  serves other requests meanwhile. That's why one Node process handles many concurrent requests.
  CPU-heavy work (like bcrypt with a high cost) *does* block that thread, which is why bcrypt cost
  matters, and why heavy work goes to worker threads or queues.
- **async/await**: syntax over Promises. `await pool.query(...)` pauses *this function* only, not
  the server. `Promise.all` runs independent queries in parallel (used in pagination and stats).
- **Long-running process**: unlike PHP-FPM (fresh process per request), a Node server keeps
  memory between requests. A **connection pool** shared across requests is natural, and global
  mutable state is dangerous (it's shared by all users).
- **Modules**: ES modules (`import`/`export`, `"type": "module"`). With NodeNext, imports end in
  `.js` even in `.ts` files, because that's the compiled file name.
- **TypeScript**: compiled to JavaScript (`tsc`) for production; in dev `tsx` runs TS directly.
- **Graceful shutdown**: on `SIGTERM` (e.g. from Docker) we stop accepting requests, finish open
  ones and close the DB pool (`server.ts`).

---

## 17. Trade-offs and what I would improve next

- **Refresh tokens** (short-lived access token + refresh token in an httpOnly cookie) instead of one 1-day token.
- **Rate limiting** on `/auth/login` (`express-rate-limit`) against brute force.
- **Full-text search** (`tsvector` + GIN index) or `pg_trgm` once there are many tickets. `ILIKE '%x%'` can't use a normal index.
- **Keyset (cursor) pagination** for very large lists (OFFSET gets slower as pages grow).
- **Email notifications** via a job queue (like Laravel queues: BullMQ + Redis).
- **Audit log** of status and assignee changes, and **file attachments**.
- **Frontend tests** (React Testing Library) and end-to-end tests (Playwright).
- **Streaming AI replies** so the draft appears word by word.

Saying "here is what I would do next and why" shows senior thinking.

---

## 18. 2-minute pitch

> "I built a client support portal: customers open tickets, agents and admins handle them. The
> backend is Node.js with Express 5 and TypeScript on PostgreSQL. I used plain SQL with `pg`,
> migrations, constraints and indexes, so the database itself enforces the rules. Auth is
> JWT with bcrypt, and authorization happens at three levels: route middleware by role, data
> scoping in the service layer (customers only ever query their own tickets) and field-level
> rules like 'agents can only assign themselves'. All input is validated with Zod, and a central
> error handler returns one consistent error format without leaking internals. There are 76
> integration tests with Vitest and Supertest against a real Postgres, running in GitHub Actions.
> The frontend is React with Redux Toolkit and RTK Query, so caching and refetching after changes
> are automatic. There's also an AI feature with Claude that summarises tickets, drafts replies and
> suggests priority, using structured outputs, with a rule-based fallback so it works without a key.
> Everything runs with one `docker compose up`."

## 19. Demo script (5 minutes)

1. Log in as **customer** → open a ticket ("Payment failed at checkout") → click **Suggest priority** → submit.
2. Log out, log in as **agent** → dashboard → ticket list → filter **Unassigned** → open the new ticket.
3. **Assign to me**, set status **In progress**, click **Summarise**, click **Suggest reply**, edit, send.
4. Add an **internal note**.
5. Log in as the customer again → the reply is visible, the internal note is not.
6. Log in as **admin** → **Users** → create an agent → assign the ticket to them.
7. Show the code path for one request (section 4) and run `npm test`.

---

## 20. The 20 most likely interview questions (with short answers)

**1. Walk me through what happens when a request hits your API.**
Global middleware (helmet, cors, JSON parsing) → router → `requireAuth` verifies the JWT and loads
the user → controller validates input with Zod → service applies business and permission rules →
repository runs parameterised SQL → JSON response. Any thrown error goes to the central error handler.

**2. How does JWT authentication work, and why is it "stateless"?**
At login the server signs `{ sub: userId, role, exp }` with a secret. The client sends it as
`Authorization: Bearer <token>`; the server verifies the signature and expiry without a session
store. I *also* load the user from the database on each request, so deleted users or changed roles
take effect immediately. That trades a little statelessness for safety.

**3. Where do you store the token on the client, and what are the risks?**
In Redux, persisted to `localStorage`, sent as a Bearer header. The risk is XSS, because JavaScript
can read it. The alternative is an httpOnly cookie, which then needs CSRF protection. React's
escaping limits XSS; in production I'd consider short-lived access tokens plus a refresh token in an
httpOnly cookie.

**4. How do you store passwords?**
Hashed with bcrypt (cost 12): slow on purpose and salted automatically. They're never stored or
returned in plain text, and the hash never leaves the repository. Login uses the same error for a
wrong password and an unknown email to prevent user enumeration.

**5. How did you implement role-based access control?**
At three levels: route middleware (`requireRole('admin')`), data scoping in services (customers'
queries are always filtered by their own id; another customer's ticket returns 404), and field and
action rules (only staff change status or write internal notes; agents assign only themselves). The
UI hides things too, but the server is the real guard.

**6. What is middleware in Express? How is it different from Laravel?**
A function `(req, res, next)` that runs in order and can modify the request, end the response, or
call `next()`. It's the same concept as Laravel middleware. Error middleware has four arguments
`(err, req, res, next)`. In Express 5, errors thrown in async handlers are forwarded automatically.

**7. How do you handle errors?**
Services throw `AppError` with a status code. One error handler maps `ZodError` → 400, `AppError`
→ its status, malformed JSON → 400, PostgreSQL unique violation → 409, and everything else → a
generic 500 that never leaks internals. Every error has the same JSON shape.

**8. How do you validate input?**
Zod schemas for body, params, query string and even environment variables. `parse()` returns typed,
clean data (unknown fields stripped) or throws. It plays the role of Laravel Form Requests, and the
schemas double as TypeScript types.

**9. How do you prevent SQL injection without an ORM?**
Every value is passed as a `$1, $2` parameter, never concatenated into SQL. For parts that can't be
parameters (`ORDER BY`), I map a whitelisted key to a fixed SQL fragment. Search terms also escape
`%` and `_`.

**10. Why plain SQL instead of an ORM like Prisma or Sequelize?**
Full control and transparency: I can explain every query, use PostgreSQL features (CHECK
constraints, `FILTER`, `json_build_object`, triggers) and avoid N+1 problems. The cost is more manual
mapping; the repository layer keeps that in one place. For a bigger team I'd consider a query
builder like Kysely or an ORM.

**11. How did you design the database?**
Users, tickets and comments with foreign keys and deliberate delete rules (RESTRICT for customers,
SET NULL for assignees, CASCADE for comments), CHECK constraints for enums, a case-insensitive unique
email index, an `updated_at` trigger, `resolved_at` for metrics, and indexes that match the queries.

**12. How do pagination, filtering and search work?**
The query string is validated and coerced with Zod, and the WHERE clause is built from parameters.
Pagination uses `LIMIT/OFFSET` plus a parallel `count(*)` for the total. Search is `ILIKE` on title
and description. For scale I'd move to cursor pagination and full-text search.

**13. How did you test the API?**
Vitest + Supertest integration tests against a real PostgreSQL test database: `createApp()` is
tested in memory, tables are truncated before each test, and the test DB is created and migrated
automatically. That's 76 tests covering auth, RBAC, tickets, comments, stats and AI. The external
AI call is mocked.

**14. Explain the Node.js event loop. Why is Node good for an API like this?**
JavaScript runs on one thread; I/O (DB queries, HTTP calls) is non-blocking, so while one request
waits for Postgres, Node serves others. That suits I/O-heavy APIs. CPU-heavy work blocks the loop,
so it should be kept small or moved to workers or queues.

**15. What's the difference between `async/await` and Promises? When do you use `Promise.all`?**
`async/await` is cleaner syntax over Promises: `await` pauses the current function, not the
server. `Promise.all` runs independent operations in parallel. I use it for the page rows plus total
count, and for the stats queries.

**16. Why Redux Toolkit and RTK Query? How does caching work?**
RTK Query declares every endpoint once and generates hooks with loading, error and caching built
in. Queries provide tags and mutations invalidate them, so after updating a ticket the detail, list
and stats refetch automatically. The auth slice holds the user and token. That's much less code than
manual `useEffect` fetching or classic Redux.

**17. How do you protect routes on the frontend?**
A `RequireAuth` component wraps routes: no user → redirect to login (remembering where they were),
wrong role → redirect to tickets. A 401 from any API call logs the user out automatically. This is
only for user experience; the server enforces everything.

**18. How does the AI feature work, and what happens without an API key?**
A service uses a strategy pattern: with a key, it calls Claude through the Anthropic SDK with
structured outputs (a Zod schema, so the reply is validated JSON); on any failure it falls back to
keyword and template rules. Without a key, the rules run directly. Results carry `source: 'ai' |
'rules'`. Ticket text is wrapped in tags and treated as data to defend against prompt injection, and
agents review AI replies before sending.

**19. How do Docker and CI work in this project?**
Multi-stage Dockerfiles (build stage → small runtime image, non-root user, health check, migrations
on start); nginx serves the React build and proxies `/api`. docker-compose starts Postgres, API and
client in dependency order using health checks. GitHub Actions runs typecheck and tests against a
Postgres service container, builds the client and builds the Docker images on every push.

**20. What would you improve or do differently for production?**
Refresh tokens and rate limiting on login, full-text search and cursor pagination for scale, a job
queue for email notifications, an audit log, structured logging and monitoring, frontend and
end-to-end tests, and secrets in a proper secret manager instead of env defaults.
