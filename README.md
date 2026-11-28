# Pharma Map — Smart Medicine Supply & Healthcare Capacity Platform

> **Team JTO** · **10Alytics Global Hackathon (Track 1: Health / SDG 12)**  
> *Smarter Medicine Distribution. Less Waste. Better Healthcare.*

Pharma Map is a full-stack healthcare operations and access platform combining:
1. **Batch-Level Medicine Inventory, Expiry Alerts & Procurement Review** (stopping avoidable pharmaceutical waste and blind over-ordering).
2. **Public Medicine Availability Discovery & Lightweight Appointment Booking** (helping patients locate participating verified facilities and available care).
3. **Health System Strain & Capacity Analytics** powered by the 10Alytics Track 1 Case Study Dataset (`2018–2024` across `32` countries and `212` regions).

> **Important Scope & Data Notice:**  
> - Operational pharmacy/clinic records seeded by `npm run seed` are clearly flagged (`isSeedDemo: true`) for hackathon demonstration.  
> - The 10Alytics Track 1 dataset (`data/*.csv`) is **synthetic** training data (*UK and Global Health System Performance, 2018 to 2024*) and must not be cited as real-world clinical evidence.  
> - Pharma Map is not an EHR, e-prescribing system, or barcode-based drug authenticity verifier.

---

## Repository Structure

```text
Pharma-Map/
├── Frontend/          # Vite + Tailwind CSS v4 + Vanilla JS web app (Stages 1–4)
│   └── docs/
│       └── API_CONTRACT.md
├── Backend/           # Node.js + TypeScript + Express + Prisma (PostgreSQL) modular monolith
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── seed.ts            # Operational demo seed (isSeedDemo=true)
│   │   └── import-dataset.ts  # Imports data/*.csv into dataset_* tables
│   ├── scripts/
│   │   └── smoke.ts           # End-to-end live API verification
│   ├── src/
│   │   ├── config/
│   │   ├── lib/
│   │   ├── middleware/
│   │   └── modules/           # auth, facilities, medicines, inventory, procurement, discovery, appointments, notifications, analytics
│   └── tests/
│       └── calculations.test.ts
├── data/              # 10Alytics Track 1 Case Study Dataset + DATA_DICTIONARY.md + CHALLENGE_BRIEF.docx
└── README.md
```

---

## Tech Stack
* **Frontend:** Vite 8, Tailwind CSS v4, Vanilla ES Modules (`Frontend/`)
* **Backend:** Node.js 24, TypeScript, Express, Zod, JWT (`jsonwebtoken` + `bcryptjs`), Helmet, CORS, Rate Limiting (`Backend/`)
* **Database:** PostgreSQL (hosted on Supabase via Session Pooler) + Prisma ORM (`Backend/prisma/schema.prisma`)

---

## Local Development Setup

### Prerequisites
* Node.js `20.19+` or `22+` (verified on `v24.13.1`)
* PostgreSQL `15+` (local PostgreSQL or Supabase/Neon connection URI)

### 1. Backend Setup (`http://localhost:4000/api/v1`)
```bash
cd Backend
cp .env.example .env
# Set DATABASE_URL (PostgreSQL / Supabase Session Pooler URI) and JWT_SECRET in .env

npm install
npx prisma generate
npx prisma db push
npm run seed            # Seeds demo facilities, role users, medicines, batches, policies, slot
npm run seed:dataset    # Imports 10Alytics CSVs from ../data/ into dataset_* tables
npm run dev
```

Verify backend build, unit tests, and live API smoke test:
```bash
npm run build
npm test
npx tsx scripts/smoke.ts
```

### 2. Frontend Setup (`http://localhost:5173`)
```bash
cd Frontend
npm install
cp .env.example .env.local
```
Update `Frontend/.env.local` to connect to the live backend:
```env
VITE_USE_MOCKS=false
VITE_API_URL=http://localhost:4000/api/v1
```
Then run:
```bash
npm run dev
```

### Demo Credentials (Seeded by `npm run seed`, Password: `DemoPass123!`)
* `admin@pharmamap.demo` — Platform Admin / Facility Manager
* `stock@pharmamap.demo` — Pharmacist / Stock Officer
* `procurement@pharmamap.demo` — Procurement Officer
* `provider@pharmamap.demo` — Doctor / Provider

---

## Backend API Overview (`/api/v1`)
* **Health:** `GET /health`
* **Auth:** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
* **Facilities:** `POST /facilities`, `GET /facilities`, `GET /facilities/:id`, `PATCH /facilities/:id/verification`, `POST /facilities/:id/members`
* **Medicines:** `GET /medicines?search=`, `POST /medicines`
* **Inventory & Alerts:** `GET /inventory`, `POST /inventory/batches`, `GET /inventory/batches/:id`, `POST /inventory/batches/:id/transactions`, `GET /inventory/alerts`, `GET /inventory/expiring`, `GET /inventory/low-stock`
* **Procurement:** `PUT /procurement/policies`, `GET /procurement/recommendations`, `GET /procurement/requests`, `POST /procurement/requests`, `PATCH /procurement/:id/status`
* **Public Discovery:** `GET /discovery/medicines?search=`, `GET /discovery/facilities?medicineId=&lat=&lng=`
* **Appointments & Notifications:** `GET /appointment-slots`, `POST /appointment-slots`, `POST /appointments`, `GET /appointments`, `PATCH /appointments/:id/status`, `GET /notifications`, `POST /notifications/test`
* **Analytics & Dataset:** `GET /analytics/stock`, `GET /analytics/waste`, `GET /analytics/shortages`, `GET /analytics/system-strain`

---

## Deployment Guide
* **Database (Supabase PostgreSQL):**
  1. Provision a PostgreSQL database and copy the **Session Pooler** URI (`port 5432`) into `DATABASE_URL`.
  2. Run `npx prisma db push`, `npm run seed`, and `npm run seed:dataset` from `Backend/`.
* **Backend (Render / Railway / Node Host):**
  * Root directory: `Backend`
  * Build command: `npm install --include=dev && npx prisma generate && npm run build`
  * Start command: `npm start`
  * Environment variables: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN=<your-frontend-url>`, `NODE_ENV=production`, `SMS_PROVIDER=demo`
* **Frontend (Vercel / Netlify):**
  * Root directory: `Frontend`
  * Build command: `npm run build`
  * Output directory: `dist`
  * Environment variables: `VITE_USE_MOCKS=false`, `VITE_API_URL=<your-backend-url>/api/v1`
