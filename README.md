# FinTrack

A USD finance tracker built with **FastAPI, PostgreSQL, React, TypeScript, and Google Gemini**. Manage transactions, understand spending, and ask questions about your recorded finances.

## Features

- **Transactions:** create, edit, and delete income and expenses; search descriptions; filter by type, category, and date; sort by date. Records are grouped by date, with 50 loaded at a time. Totals cover the entire filtered selection.
- **Dashboard:** monthly and all-time income, expenses, and balance; category breakdowns with amounts and shares; comparison with the previous month. Open matching transactions directly from a category.
- **Add with AI:** describe one transaction in any language, review and edit the parsed draft, then confirm or cancel. Nothing is saved automatically.
- **Financial Assistant:** Gemini selects validated read-only analytics tools and writes a short answer using server-calculated facts. Answers include the period, financial visualizations, and expandable **Data used** snapshots of the actual tool calls.
- **Responsive interface:** a minimal light theme, desktop tables, compact mobile lists, accessible dialogs and date controls, and `Ctrl/Cmd + K` to focus transaction search.
- **Reliable workflows:** preserved filters and periods, unsaved-change protection, offline feedback, and safe retries for transaction creation. Manual transactions remain available independently of Gemini.

## Run

Requires Docker Compose. From the project root (copy the example only for the first setup):

```powershell
Copy-Item .env.example .env
docker compose up --build -d --wait
```

Open [FinTrack](http://localhost:5173) or [API docs](http://localhost:8000/docs). If port 8000 is occupied, change both `BACKEND_PORT` and `VITE_API_BASE_URL` in `.env`.

Migrations run automatically. PostgreSQL uses a persistent named volume; `docker compose down` preserves data. **`docker compose down -v` deletes it.** Optional September/October 2026 reference records:

```powershell
docker compose exec backend python -m scripts.seed_reference
```

Compose runs development servers, including Vite; it is not a public production deployment. This MVP has one user and no authentication. Ports are bound to loopback. `POSTGRES_*` configures the database connection; `APP_TIMEZONE` (default `UTC`) defines “today” consistently for forms, analytics and AI. Restart the backend after changing server settings.

## Gemini and data sharing

Create a key in [Google AI Studio](https://aistudio.google.com/apikey), add `GEMINI_API_KEY` to the server `.env`, then run `docker compose up -d --force-recreate backend`. The model is configured by `GEMINI_MODEL`. Keep the key out of Git and frontend variables. Manual transactions work without Gemini.

AI requests use temperature 0, bounded output, timeouts and retries. `AI_REQUESTS_PER_MINUTE` limits parse/assistant requests per client IP in each backend process. This development limit is not a distributed production quota.

**AI input text, assistant questions, and necessary financial summaries are sent to the external Google Gemini API.** The selected tools return periods, categories, counts, amounts and percentages. Transaction descriptions and a database dump are not sent by Assistant. All financial calculations happen on the backend; generated SQL is never executed. AI drafts are saved only after confirmation. Earlier answers keep their original snapshots. Unverifiable numerical output uses server facts as a fallback.

Assistant makes one additional structured review call to check wording, periods, category attribution and change direction against the same facts, within the shared request deadline. Rejected or unreviewed prose is replaced by neutral server facts. Translated fallback templates cannot change or reorder the server values. Without Gemini, positively recognized Ukrainian questions use Ukrainian fallback messages; other or ambiguous languages use English. Other fallback translations require an available provider. Invalid provider output is distinguished as `ai_invalid_response` (HTTP 502 for parsing), while service/network failures use `ai_unavailable` (HTTP 503). Semantic review is model-based and cannot guarantee perfect wording; arithmetic and value substitution remain server-controlled.

Screen filters and periods live in the URL. Drafts and up to 20 chat exchanges use validated session storage in the current browser tab. Creation retries reconcile the original receipt before saving changed input; unresolved receipts older than seven days require manual review. Server receipts expire after 30 days without deleting financial records. Updates and deletes require the current integer `version` to prevent silent overwrites.

## Tests

Requires Python 3.14, uv, Node.js 24, and Docker:

```powershell
docker compose --profile test up -d --wait test-db
$env:TEST_DATABASE_URL = "postgresql+psycopg://finance_test:finance_test@127.0.0.1:55432/finance_test"
cd backend
uv sync --frozen
uv run --frozen pytest
cd ../frontend
npm ci
npm run api:check
npm run lint
npm run format:check
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Integration tests and the real-stack browser smoke test use isolated PostgreSQL schemas in a database whose name ends in `_test`. Integration tests skip without `TEST_DATABASE_URL`; browser tests require it. If 55432 is busy, set `TEST_DB_PORT` before starting `test-db` and use that port in the URL. Browser tests start their own backend on 8002 and Vite on 5174. Do not point test commands at a working finance database.

Backend checks: `uv run ruff check app tests scripts alembic`, `uv run ruff format --check app tests scripts alembic`, and `uv run pyright`. After API changes, run `npm run api:generate` in `frontend`; CI checks generated types for drift and type-checks application and test code.

**Automated tests never call real Gemini:** provider responses are mocked and external backend HTTP is blocked. Check the real API separately in the app by reviewing an AI draft and asking Assistant about a period with recorded transactions.
