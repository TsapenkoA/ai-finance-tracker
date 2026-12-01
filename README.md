# AI Finance Tracker

FinTrack is a personal finance web app with **AI-powered transaction entry** and an assistant for exploring recorded income and expenses.

> **Status:** The shared FinTrack design and manual transaction management are available on desktop and mobile, with keyboard-accessible navigation, forms, filters, and pagination. Analytics and AI are planned.


## Tech Stack

- **Backend:** Python 3.14, FastAPI, SQLAlchemy, Alembic, PostgreSQL.
- **Frontend:** React, TypeScript, Vite, Tailwind CSS.
- **AI:** Google Gemini API.
- **Local runtime:** Docker Compose.

# Planned Features

- **Dashboard:** view totals, category breakdowns, and monthly comparisons.
- **AI entry:** turn text into an editable draft; save only after confirmation.
- **Assistant:** ask questions about your transactions and inspect the data used.

## Local Setup

Requires Docker with Compose. From the project root:

```powershell
Copy-Item .env.example .env
docker compose up --build -d --wait
```

Open [the app](http://localhost:5173) or [API docs](http://localhost:8000/docs). If port 8000 is occupied, change both `BACKEND_PORT` and `VITE_API_BASE_URL` in `.env`. PostgreSQL is internal to Compose; its named volume preserves data across restarts.

Migrations run before the API starts. To add the optional September/October 2026 sample data (8 records, existing records are not overwritten):

```powershell
docker compose exec backend python -m scripts.seed_reference
```

Stop with `docker compose down`. Adding `-v` deletes local database data.

## Transactions API

`/api/v1/transactions` supports POST, GET, PATCH, and DELETE (item routes use `/{id}`). Filters: `type`, `category`, `date_from`, `date_to`, and description search `q`; `sort` accepts `asc` or `desc`. Pass `page` for numbered pagination and filtered totals, or omit it for cursor pagination. Both default to 50 records, maximum 100. Keep filters and sorting unchanged when following `next_cursor`. Categories are available at `/api/v1/categories`.

Send amounts as decimal strings, for example `"24.50"`. More than two decimal places are rejected by both API and database. `source` is server-controlled and cannot be changed through CRUD. Errors return `code`, `message`, and `fields`.

## Checks

With Python 3.14, uv, and Node.js 24 installed:

```powershell
docker compose --profile test up -d --wait test-db
$env:TEST_DATABASE_URL = "postgresql+psycopg://finance_test:finance_test@127.0.0.1:55432/finance_test"
cd backend
uv run --frozen pytest
cd ../frontend
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Without `TEST_DATABASE_URL`, PostgreSQL integration tests are skipped. Tests use isolated schemas in a database whose name must end in `_test`. If port 55432 is busy, set `TEST_DB_PORT` in `.env` and use that port in `TEST_DATABASE_URL`. The test database uses temporary storage, separate from application data.

Frontend unit tests cover validation and USD formatting. Playwright covers desktop, mobile, and keyboard workflows with a mocked API in an isolated browser.
