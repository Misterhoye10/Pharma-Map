# Pharma Map Backend

Modular monolith REST API for **Pharma Map** (Node.js + TypeScript + Express + PostgreSQL + Prisma), aligned with **PRD v1.1** and `Frontend/docs/API_CONTRACT.md`, plus synthetic case-study benchmark analytics from the 10Alytics Track 1 dataset (`../data/`).

## Prerequisites
- Node.js 20+ (verified on v24.13.1)
- PostgreSQL 15+ (local PostgreSQL 18 or managed Neon/Supabase/Render URL)

## Setup
```bash
cd Backend
cp .env.example .env
# Edit .env and set DATABASE_URL and JWT_SECRET
npm install
npx prisma generate
npx prisma db push      # or: npx prisma migrate dev --name init
npm run seed            # loads clearly-labelled demo operational data (isSeedDemo=true)
npm run seed:dataset    # imports 10Alytics synthetic dataset CSVs from ../data/
npm run dev             # starts API on http://localhost:4000/api/v1
```

## Demo Credentials (seeded by `npm run seed`, password `DemoPass123!`)
- `admin@pharmamap.demo` — Platform Admin / Facility Manager
- `stock@pharmamap.demo` — Pharmacist / Stock Officer
- `procurement@pharmamap.demo` — Procurement Officer
- `provider@pharmamap.demo` — Doctor / Provider

## Scripts
- `npm run build` — TypeScript compile to `dist/`
- `npm test` — Run unit tests (`tests/calculations.test.ts`)
- `npm run seed` — Seed demo facilities, users, medicines, batches, policies, and appointment slot
- `npm run seed:dataset` — Import `data/*.csv` into `dataset_*` PostgreSQL tables

## Implemented API Modules (`/api/v1`)
- **Auth:** `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- **Facilities:** `POST /facilities`, `GET /facilities`, `GET /facilities/:id`, `PATCH /facilities/:id/verification`, `POST /facilities/:id/members`
- **Medicines:** `GET /medicines?search=`, `POST /medicines`
- **Inventory & Alerts:** `GET /inventory`, `POST /inventory/batches`, `GET /inventory/batches/:id`, `POST /inventory/batches/:id/transactions`, `GET /inventory/alerts`, `GET /inventory/expiring`, `GET /inventory/low-stock`
- **Procurement:** `PUT /procurement/policies`, `GET /procurement/recommendations`, `GET /procurement/requests`, `POST /procurement/requests`, `PATCH /procurement/:id/status`
- **Public Discovery:** `GET /discovery/medicines?search=`, `GET /discovery/facilities?medicineId=&lat=&lng=`
- **Appointments & SMS Adapter:** `GET /appointment-slots`, `POST /appointment-slots`, `POST /appointments`, `GET /appointments`, `PATCH /appointments/:id/status`, `GET /notifications`, `POST /notifications/test`
- **Analytics:** `GET /analytics/stock`, `GET /analytics/waste`, `GET /analytics/shortages`, `GET /analytics/system-strain` (10Alytics synthetic dataset insights)
