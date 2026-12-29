# Client Support Portal

A full-stack support ticket system: customers open tickets, a support team of agents and admins
handles them. Built with **React + Redux Toolkit** on the front end and **Node.js + Express +
PostgreSQL** on the back end, with role-based access control, AI-assisted triage, integration tests,
Docker and CI.

![CI](https://github.com/ansam56/client-support-portal/actions/workflows/ci.yml/badge.svg)

## Screenshots

Screenshots of the main screens, taken from the running app with the seeded demo data:

- [Login](docs/screenshots/login.jpg): with one-click demo accounts
- [Ticket list](docs/screenshots/ticket-list.jpg): admin view with search, filters and sorting
- [Ticket details with AI](docs/screenshots/ticket-detail-ai.jpg): agent view with an internal note, AI summary and suggested reply
- [Dashboard](docs/screenshots/dashboard.jpg): tickets by status and priority, unassigned count, average resolution time
- [Admin users](docs/screenshots/admin-users.jpg): user list and the form for adding agents
- [Mobile view](docs/screenshots/mobile-ticket-list.jpg): ticket list on a phone-size screen

All images are in [docs/screenshots/](docs/screenshots/).

## Features

**Roles (RBAC)**

| | Customer | Agent | Admin |
|---|:-:|:-:|:-:|
| Register, open tickets, reply | ✅ | | |
| See own tickets only | ✅ | | |
| See and filter all tickets | | ✅ | ✅ |
| Change status and priority | | ✅ | ✅ |
| Assign a ticket to themselves | | ✅ | ✅ |
| Assign a ticket to any agent | | | ✅ |
| Internal notes (hidden from customers) | | ✅ | ✅ |
| Dashboard stats, AI summary and reply | | ✅ | ✅ |
| Manage users (create agents) and delete tickets | | | ✅ |

**Core**
- JWT authentication with bcrypt-hashed passwords; routes protected by role on the server *and* in the UI
- Tickets: create, view, update, delete; status (`open`, `in_progress`, `resolved`, `closed`) and priority (`low` to `urgent`)
- Search (title and description), filters (status, priority, assignee), sorting and pagination
- Conversation thread with public replies and internal notes
- Dashboard: tickets by status and priority, unassigned count, average resolution time
- **AI**: ticket summary, suggested reply and automatic priority on creation. It uses Claude (Anthropic API)
  when `ANTHROPIC_API_KEY` is set, and a rule-based fallback otherwise, so the app and tests work without a key.

**Engineering**
- TypeScript everywhere, Zod validation, central error handling with one consistent error format
- Plain SQL with `pg`: migrations, constraints and indexes, parameterised queries
- 76 integration and unit tests (Vitest + Supertest) against a real PostgreSQL database
- Docker multi-stage images and docker-compose; GitHub Actions CI with a Postgres service

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, TypeScript, Vite, Redux Toolkit + RTK Query, React Router, plain CSS (responsive) |
| Backend | Node.js 22, Express 5, TypeScript, PostgreSQL 16 (`pg`), Zod, bcryptjs, jsonwebtoken |
| AI | `@anthropic-ai/sdk` with structured (JSON schema) outputs, plus a rule-based fallback |
| Testing | Vitest, Supertest |
| DevOps | Docker, docker-compose, nginx, GitHub Actions |

## Project structure

```
client-support-portal/
├─ server/                     Express API
│  ├─ migrations/              plain SQL migrations (0001_..., 0002_...)
│  ├─ src/
│  │  ├─ app.ts                builds the Express app (middleware → routes → error handler)
│  │  ├─ server.ts             starts the HTTP server
│  │  ├─ config/env.ts         environment variables, validated with Zod
│  │  ├─ db/                   connection pool, migration runner, PG error helpers
│  │  ├─ middleware/           auth (requireAuth, requireRole), error handler
│  │  ├─ modules/              one folder per feature: routes → controller → service → repository
│  │  │  ├─ auth/  users/  tickets/  comments/  stats/  ai/
│  │  ├─ scripts/              db:create, db:migrate, db:seed
│  │  └─ utils/                AppError, JWT, password hashing
│  └─ tests/                   integration tests + helpers
├─ client/                     React app
│  └─ src/
│     ├─ app/                  Redux store and typed hooks
│     ├─ services/api.ts       RTK Query: every API endpoint + generated hooks
│     ├─ features/auth/        auth slice, login and register pages
│     ├─ pages/                tickets, ticket detail, new ticket, dashboard, users
│     └─ components/           layout, route guard, badges, pagination
├─ docker-compose.yml
├─ .github/workflows/ci.yml
└─ docs/STUDY_GUIDE.md         how everything works, plus interview Q&A
```

## Run it with Docker (easiest)

Requires Docker Desktop.

```bash
docker compose up --build
```

Then open **http://localhost:8080**. The API is also available at http://localhost:4000/api.
The database is migrated and seeded with demo data automatically. To enable real AI, put
`ANTHROPIC_API_KEY=...` in a `.env` file next to `docker-compose.yml` (see `.env.example`).

## Run it locally (development)

Requires Node.js 22+ and PostgreSQL 16+.

```bash
# 1. API
cd server
npm install
cp .env.example .env          # then set DATABASE_URL (your postgres password/port) and JWT_SECRET
cp .env .env.test             # then change NODE_ENV=test and the database name to support_portal_test
npm run db:create             # creates the database from DATABASE_URL
npm run db:migrate            # applies migrations
npm run db:seed               # demo users and tickets
npm run dev                   # http://localhost:4000

# 2. Frontend (second terminal)
cd client
npm install
npm run dev                   # http://localhost:5173 (proxies /api to :4000)
```

**AI (optional):** set `ANTHROPIC_API_KEY` in `server/.env`. To get a key, sign in to the
[Claude Console](https://platform.claude.com/) and create one there (the `ant` CLI can also handle
sign-in for local development: `ant auth login`, see
https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart). Without a key, the
rule-based fallback is used and the UI shows a **Rules** badge instead of **AI**. Ticket content
is sent to the Anthropic API only when a key is set.

### Tests

```bash
cd server
npm test            # creates + migrates the test database automatically, then runs all tests
npm run typecheck
```

## Demo accounts

All seeded accounts use the password **`Password123!`** (demo data only).

| Role | Email |
|---|---|
| Admin | admin@example.com |
| Agent | agent@example.com, agent2@example.com |
| Customer | customer@example.com, customer2@example.com |

The login page also has one-click buttons that fill in these accounts.

## API endpoints

All endpoints are under `/api`. Send `Authorization: Bearer <token>` except for register and login.
Errors always look like `{ "error": { "message": "...", "details": { ... } } }`.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/health` | public | API + database health |
| POST | `/auth/register` | public | Create a customer account → `{ user, token }` |
| POST | `/auth/login` | public | Log in → `{ user, token }` |
| GET | `/auth/me` | logged in | Current user |
| GET | `/tickets` | logged in | List tickets. Query: `status`, `priority`, `assignee` (`me`, `unassigned` or id), `search`, `sort` (`newest`, `oldest`, `updated`, `priority`), `page`, `pageSize`. Customers only get their own. |
| POST | `/tickets` | customer | Open a ticket (`title`, `description`, optional `priority`; otherwise suggested) |
| GET | `/tickets/:id` | owner / staff | Ticket details |
| PATCH | `/tickets/:id` | owner / staff | Customers: `title`, `description`. Staff: `status`, `priority`, `assigneeId` (agents: only themselves) |
| DELETE | `/tickets/:id` | admin | Delete a ticket and its comments |
| GET | `/tickets/:id/comments` | owner / staff | Conversation (internal notes only for staff) |
| POST | `/tickets/:id/comments` | owner / staff | Add a reply (`body`) or internal note (`isInternal: true`, staff only) |
| POST | `/tickets/:id/ai/summary` | staff | AI summary + key points |
| POST | `/tickets/:id/ai/reply` | staff | AI-drafted reply |
| POST | `/ai/priority` | logged in | Suggest a priority for a draft (`title`, `description`) |
| GET | `/ai/status` | logged in | `{ enabled }`: whether Claude or the rules are active |
| GET | `/stats` | staff | Dashboard numbers |
| GET | `/users` | admin | List users (optional `role` filter) |
| POST | `/users` | admin | Create a user (`name`, `email`, `password`, `role`) |

## License

MIT
