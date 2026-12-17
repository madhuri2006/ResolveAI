# ResolveAI
AI-Powered Customer Support and Issue Resolution Platform

## Overview

ResolveAI is a customer support platform with separate customer, agent and administrator workflows.

### Main capabilities

- Customer registration/login and ticket creation.
- AI-assisted ticket classification and prioritization.
- Ticket categories, sentiment and AI summaries.
- Agent ticket management and assignment filtering.
- Customer-agent conversations.
- AI-assisted response generation.
- Ticket status management.
- Admin dashboard, user management and agent assignment.
- SLA policies, deadline tracking and breach metrics.
- Analytics and operational visibility.
- JWT authentication and role-based authorization.
- API security middleware, CORS, Helmet and rate limiting.

## Technology

- Frontend: Next.js, React, TypeScript, Tailwind CSS.
- Backend: Node.js, Express, TypeScript.
- Database: PostgreSQL.
- ORM: Prisma.
- AI: Gemini API integration.
- Authentication: JWT.

## Project structure

```text
ResolveAI/
  frontend/
    src/app/
    .env.example
  backend/
    prisma/
    src/
    .env.example
  README.md
```

## Prerequisites

- Node.js and npm.
- PostgreSQL.
- A database named `resolveai`.
- Gemini API key if using Gemini-powered functionality.

Docker and WSL are not required for local development.

## Backend setup

Open PowerShell:

```powershell
cd C:\Users\Dell\Desktop\ResolveAI\backend
npm install
```

Create your local environment file:

```powershell
Copy-Item .env.example .env
notepad .env
```

Set your actual PostgreSQL password and a unique JWT secret in `.env`.

Generate Prisma Client and apply migrations:

```powershell
npx prisma generate
npx prisma migrate deploy
```

For a new local development database where migrations have not yet been applied, use:

```powershell
npx prisma migrate dev
```

Start the backend:

```powershell
npm run dev
```

Backend URL: `http://localhost:5000`

Health endpoint: `http://localhost:5000/api/health`

## Frontend setup

Open a second PowerShell window:

```powershell
cd C:\Users\Dell\Desktop\ResolveAI\frontend
npm install
Copy-Item .env.example .env.local
notepad .env.local
```

Set:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

Start the frontend:

```powershell
npm run dev
```

Frontend URL: `http://localhost:3000`

## Production builds

Backend:

```powershell
cd C:\Users\Dell\Desktop\ResolveAI\backend
npm run build
npm start
```

Frontend:

```powershell
cd C:\Users\Dell\Desktop\ResolveAI\frontend
npm run build
npm start
```

Configure production environment variables on the hosting platforms. Do not deploy development secrets.

## Main routes

| Route | Purpose |
|---|---|
| `/` | Agent workspace |
| `/customer` | Customer portal |
| `/admin` | Admin dashboard |
| `/admin/tickets` | Admin ticket management |
| `/admin/sla` | SLA management |

## Security checklist

- Use a unique JWT secret in production.
- Never commit `.env` or `.env.local`.
- Use HTTPS in production.
- Set `FRONTEND_URL` to the actual frontend origin.
- Set `NEXT_PUBLIC_API_URL` to the deployed backend API URL.
- Restrict database network access.
- Rotate any API keys or secrets that may have been exposed.
- Review rate limits and logging before scaling to multiple backend instances.

## Deployment

The frontend can be deployed to a Next.js-compatible host and the Express backend to a Node.js-compatible host. PostgreSQL must be hosted or otherwise accessible to the backend.

Set environment variables in the hosting provider dashboard. Run Prisma migrations as part of the backend release process.

## Important

This README documents the intended setup. A successful local build does not by itself confirm production deployment, security review, or end-to-end testing.