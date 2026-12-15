# EDUCALL CRM

**AI-Powered Education Enquiry, Telecalling & Student Registration Management Platform**

Full-stack SaaS CRM built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **MySQL (`mysql2`)**, and **Google Gemini API**.

---

## Project Structure

```text
educall-crm/
├── database/
│   ├── schema.sql          # Normalized 14-table MySQL schema with FKs & indexes
│   └── seed.sql            # Reference courses & telephony provider registry
├── backend/
│   ├── config/             # env.js, db.js (mysql2 connection pool + transactions)
│   ├── controllers/        # Auth, Dashboard, Leads, Students, Courses, Calls, Follow-ups, Registrations, Payments, Documents, Reports, AI, Settings
│   ├── middleware/         # JWT auth, RBAC, Zod validation, Multer secure uploads, error handler
│   ├── routes/             # Express REST routers
│   ├── services/           # geminiService.js, telephonyService.js (provider abstraction)
│   ├── scripts/seed.js     # Secure bcrypt-hashed admin & optional sample data seed
│   ├── uploads/            # Protected uploaded files (never served publicly)
│   ├── utils/              # Response helpers, code generator, CSV escaping, activity logger
│   ├── validators/         # Zod request schemas
│   └── server.js           # Express app entrypoint + /api/health
├── frontend/
│   └── src/
│       ├── components/     # Reusable UI primitives, Modal, Badge, ConfirmDialog, IncomingCallModal
│       ├── context/        # AuthContext, ToastContext
│       ├── layouts/        # Collapsible sidebar + top bar AppLayout
│       ├── pages/          # All 13 CRM modules + Login
│       ├── services/       # Axios API client with JWT interceptor
│       └── utils/          # Currency/date/duration formatting & badge styles
├── .env.example
└── README.md
```

---

## 1. Prerequisites

- **Node.js** 18+ (tested on Node 24)
- **MySQL** 8.0+ (or MariaDB 10.6+)

---

## 2. Database Setup

1. Create the database and tables using `database/schema.sql`:
   ```bash
   mysql -u root -p < database/schema.sql
   ```
2. Optionally load reference SQL data:
   ```bash
   mysql -u root -p educall_crm < database/seed.sql
   ```

---

## 3. Environment Configuration

Copy `.env.example` to `backend/.env` and fill in your values:

```bash
copy .env.example backend\.env
```

Key variables:
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` — MySQL credentials
- `JWT_SECRET` — Strong random string (at least 32 characters)
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` — Initial admin account created by the seed script
- `SEED_DEMO_DATA=true` — Optional flag to seed sample telecallers, leads, calls, follow-ups, a registration, and a payment
- `GEMINI_API_KEY` — Google Gemini API key (backend only, optional)
- `TELEPHONY_PROVIDER` — Defaults to `manual` (demo/manual call logging mode). Set to `generic_webhook` with `TELEPHONY_API_BASE_URL`, `TELEPHONY_API_KEY`, and `TELEPHONY_WEBHOOK_SECRET` for live telephony.

> **Never commit `backend/.env` or expose API keys in frontend code.**

---

## 4. Install & Seed

```bash
# Backend
cd backend
npm install
npm run seed

# Frontend
cd ../frontend
npm install
```

---

## 5. Run the Application

In two separate terminals:

```bash
# Terminal 1 - Backend API (http://localhost:5000)
cd backend
npm run dev
```

```bash
# Terminal 2 - Frontend App (http://localhost:5173)
cd frontend
npm run dev
```

Health check endpoint: `GET http://localhost:5000/api/health`

---

## 6. Test Login Instructions

After running `npm run seed` inside `backend/`:

- **Admin**: Use the `ADMIN_EMAIL` and `ADMIN_PASSWORD` you configured in `backend/.env` (default template in `.env.example`: `admin@educall.local` / `ChangeMe@123!`).
- **Sample Telecallers** (created only if `SEED_DEMO_DATA=true`):
  - `ananya@educall.local`
  - `rohan@educall.local`
  - Password: value of `DEMO_TELECALLER_PASSWORD` in `backend/.env`

---

## 7. Features Requiring External Credentials

| Integration | Status Without Credentials | Env Variables Required |
|---|---|---|
| **Google Gemini AI** | Shows clear "Gemini Integration Not Configured" notice and returns HTTP `503` on AI endpoints. | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| **Live Telephony (Inbound/Outbound PSTN)** | Operates transparently in **Demo / Manual Call Logging Mode**. No real phone calls are placed. | `TELEPHONY_PROVIDER`, `TELEPHONY_MODE`, `TELEPHONY_API_BASE_URL`, `TELEPHONY_API_KEY`, `TELEPHONY_WEBHOOK_SECRET` |
| **Online Payment Gateway** | Supports manual/offline payment recording (UPI, Cash, Bank Transfer, Card, Other) with transactional balance updates. | Not pre-configured |

---

## 8. Key Security Measures

- Passwords hashed with `bcryptjs` (12 rounds)
- JWT authentication verified on every protected backend endpoint
- Role-based authorization (`admin` vs `telecaller`) enforced server-side
- Parameterized `mysql2` queries to prevent SQL injection
- Database transactions for registration creation and payment balance updates
- Helmet headers, CORS restriction, and Express rate limiting
- CSV formula injection neutralization on exports
- Authenticated, MIME/extension-validated document uploads stored with random UUID filenames outside public static directories
