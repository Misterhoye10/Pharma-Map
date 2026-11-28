# 10Alytics Hackathon Portal — Ready-to-Paste Submission Copy

Use this copy when filling out the **10Alytics Submit View** portal (`Project Information`, `Innovation Story`, `Resources & Files`) and recording your `<= 10 MB` demo video.

---

## Project Name
`Pharma Map`

## One-Line Problem Statement
`Healthcare facilities lose essential medicines to expiry and blind over-ordering while patients struggle to locate available stock and care.`

## Project Description
`Pharma Map is a healthcare supply-intelligence and care-access platform built by Team JTO for Track 1 (Health / SDG 12). It combines a batch-level medicine inventory and procurement-review system for pharmacies and clinics with a public medicine-availability finder, lightweight appointment booking, and health-system capacity benchmarks from the 10Alytics 2018–2024 dataset.`

## Methodology / Project Brief
`1. Dataset Analysis (10Alytics Track 1): Audited 5 synthetic tables (32 countries, 212 health system regions, 5,936 quarterly performance rows, 1,484 workforce survey rows across 2018–2024) in Python (analysis/eda.py) and PostgreSQL to quantify pandemic ICU surges (+9.50 pp), ED 4-hour delays (trough 64.64% in 2022 Q3), elective wait growth (9.02 to 16.98 weeks), and the vacancy-burnout link (r = 0.580).`
`2. Operational Platform Architecture: Built a modular monolith REST API (Node.js, TypeScript, Express, Prisma, Supabase PostgreSQL) and responsive web app (Vite, Tailwind CSS, ES Modules).`
`3. Data Integrity & Safeguards: Implemented batch-level expiry tracking, row-locked atomic stock transactions, immutable movement logs, role-based access control, transparent reorder calculations (ADC, safety stock, confirmed incoming orders), public availability freshness labels, and atomic appointment slot capacity locks.`

## Innovation Story
`Most pharmacy tools only offer public search or lump-sum stock counts—missing why stockouts and waste happen in the first place. Pharma Map connects internal clinic operations (batch expiry alerts, immutable stock ledgers, and evidence-backed procurement review) directly to public patient medicine discovery and system-strain analytics. When budgets, beds, and staff are stretched thin, stopping avoidable medicine expiry and duplicate purchasing expands real care capacity without extra spend.`

---

## 3-Minute Demo Video Script (Keep Under 10 MB!)
1. **0:00–0:30 (Problem & Landing):** Open Pharma Map → briefly cite the 10Alytics dataset insight (ICU surges, `r = 0.580` staff burnout-to-vacancy strain, constrained resources).
2. **0:30–1:15 (Stock Officer — Batch & Expiry Risk):** Sign in as `stock@pharmamap.demo` → show Dashboard low-stock & 90-day expiring value (`DEMO-001`, `DEMO-003`, expired `DEMO-004` excluded) → open a batch → dispense stock & show immutable audit history.
3. **1:15–2:00 (Procurement Officer — Informed Decision):** Sign in as `procurement@pharmamap.demo` → open Procurement Review → show usable stock + incoming + reorder explanation → submit & approve a request (`Ordered` → `Partially received`).
4. **2:00–2:40 (Patient View — Public Medicine Discovery):** Sign out → open **Find Medicine** (`#/search`) → search `Amoxicillin` → show `Ikeja` (`Reported low stock`) vs `Wuse` (`Reported in stock`) with last-updated timestamp & phone (no private counts leaked).
5. **2:40–3:00 (Close):** Highlight PostgreSQL persistence, RBAC enforcement, and public GitHub repo (`Misterhoye10/Pharma-Map`).
