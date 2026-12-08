# FinTrack

A USD finance tracker built with **FastAPI, PostgreSQL, React, TypeScript, and Google Gemini**. Manage transactions, understand spending, and ask questions about your recorded finances.

## Features

- **Transactions:** create, edit, and delete income and expenses; search descriptions; filter by type, category, and date; sort by date; browse numbered pages with 25/50/100 rows. Totals reflect the entire filtered selection.
- **Dashboard:** monthly and all-time income, expenses, and balance; a balance trend; category breakdowns with amounts and shares; month-to-month comparisons and spending insights.
- **Add with AI:** describe one transaction in any language, review and edit the parsed draft, then confirm or cancel. Nothing is saved automatically.
- **Financial Assistant:** ask about spending, categories, balance, and monthly changes. Answers include the relevant period, financial visualizations, and expandable **Data used** snapshots.
- **Responsive interface:** desktop tables, compact mobile transaction lists, accessible dialogs, keyboard shortcuts, and **light/dark themes** with a saved preference.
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

**Automated tests never call real Gemini:** provider responses are mocked and external backend HTTP is blocked. Check the real API separately in the app by reviewing an AI draft and asking Assistant about a period with recorded transactions.
