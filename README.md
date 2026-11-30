# AI Finance Tracker

A personal finance web app with **AI-powered transaction entry** and an assistant for exploring recorded income and expenses.

> **Status:** Foundation implemented: service configuration, database readiness checks, and three-page navigation. Finance and AI features are planned.


## Tech Stack

- **Backend:** Python 3.14, FastAPI, SQLAlchemy, PostgreSQL.
- **Frontend:** React, TypeScript, Vite, Tailwind CSS.
- **AI:** Google Gemini API.
- **Local runtime:** Docker Compose.

# Planned Features

- **Transactions:** add, edit, delete, and filter income and expenses.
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

Stop with `docker compose down`. Adding `-v` deletes local database data.

## Checks

With Python 3.14, uv, and Node.js 24 installed:

```powershell
cd backend
uv run --frozen pytest
cd ../frontend
npm ci
npm run build
```
