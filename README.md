# FinTrack

A local, single-user USD finance tracker built with **FastAPI, PostgreSQL, React, TypeScript, and Gemini**. Includes manual transactions, Dashboard analytics, AI drafts, and a financial assistant. No registration, bank imports, currency conversion, budgets, forecasts, or financial advice.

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

## Gemini and data sharing

Create a key in [Google AI Studio](https://aistudio.google.com/apikey), add `GEMINI_API_KEY` to the server `.env`, then run `docker compose up -d --force-recreate backend`. The model is configured by `GEMINI_MODEL`. Keep the key out of Git and frontend variables. Manual transactions work without Gemini.

**AI input text, assistant questions, and necessary financial summaries are sent to the external Google Gemini API.** These summaries contain the relevant periods, categories, amounts, and percentages. The assistant does not upload the full database or execute generated SQL. All financial calculations happen on the backend. AI drafts are saved only after confirmation; earlier answers keep their original data snapshots.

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
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Integration tests use isolated PostgreSQL schemas; they are skipped without `TEST_DATABASE_URL`. If 55432 is busy, set `TEST_DB_PORT` before starting `test-db` and use the same port in the URL.

**Automated tests never call real Gemini:** provider responses are mocked and external backend HTTP is blocked. Check the real API separately in the app: parse a transaction, edit/cancel its draft, then confirm one; ask Assistant about October 2026. With the reference data, Housing is $800.00 and the October balance is $1,649.50. Expenses are $1,350.50 versus September's $1,200.00 (+$150.50, +12.5%).
