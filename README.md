
# ResolveAI 🤖

### AI-Powered Customer Support & Issue Resolution Platform

ResolveAI is an AI-powered customer support platform that helps companies manage customer complaints efficiently through automated ticket analysis, classification, prioritization, and SLA tracking.

## Features

- AI-powered ticket classification and prioritization.
- Sentiment analysis and AI-generated ticket summaries.
- Separate Customer, Agent, and Admin dashboards.
- Ticket creation, assignment, and status management.
- Customer-Agent real-time messaging.
- AI-assisted response generation.
- SLA policy management and deadline tracking.
- Support ticket analytics and performance monitoring.
- Secure authentication and role-based access control.

## Tech Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| AI Integration | Gemini API |
| Authentication | JWT |

## Project Structure

```text
ResolveAI/
├── backend/
│   ├── prisma/
│   ├── src/
│   ├── .env.example
│   └── package.json
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── .env.example
│   └── package.json
│
├── .gitignore
└── README.md
```

## User Roles

- **Customer:** Creates support tickets, communicates with agents, and tracks issue status.
- **Agent:** Handles assigned tickets, responds to customers, and resolves issues.
- **Admin:** Manages tickets, assigns agents, configures SLA policies, and monitors analytics.

## Getting Started

### Prerequisites

- Node.js and npm
- PostgreSQL
- Gemini API key



## Application URLs

| Application | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Customer Portal | http://localhost:3000/customer |
| Agent Dashboard | http://localhost:3000/ |
| Admin Dashboard | http://localhost:3000/admin |
| Admin Ticket Management | http://localhost:3000/admin/tickets |
| Admin SLA Management | http://localhost:3000/admin/sla |
| Backend API | http://localhost:5000 |

## Future Enhancements

- Company-specific knowledge bases using RAG.
- Automated ticket assignment.
- AI-powered customer support automation.
- Multi-organization support with isolated company data.

---

**ResolveAI – Making Customer Support Smarter with AI.**
