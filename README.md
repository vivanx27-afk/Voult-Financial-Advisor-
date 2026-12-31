# Voult-Financial-Advisor-

Voult — **Personal Finance & Wealth Planning Tool** (Educational · India 18+). Not a SEBI-registered investment advisor.

Configured for **Vercel** deployment using serverless functions (`api/`) and **Postgres** (`pg`) for persistent accounts, sessions, rate limiting, and synced app state. Database tables are created automatically on first request.

## Deploy on Vercel

1. Push this repository to GitHub.
2. In [Vercel](https://vercel.com), click **Add New → Project** and import `vivanx27-afk/Voult-Financial-Advisor-`.
3. Click **Deploy** (no custom build command or output directory needed — Vercel serves `public/` and runs `api/*.js`).
4. In your Vercel project dashboard, go to **Storage** → **Create Database** → choose **Neon Postgres** (or **Supabase**) and connect it to the project. Vercel automatically sets `DATABASE_URL` / `POSTGRES_URL`.
5. Redeploy the latest deployment from **Deployments** so the new environment variables take effect.

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes (for accounts) | Postgres connection string. `POSTGRES_URL` and `POSTGRES_PRISMA_URL` are also automatically detected. |

## Local Development

```bash
npm install
# Copy .env.example to .env and set DATABASE_URL
npm start
```

Open `http://localhost:3000`.
