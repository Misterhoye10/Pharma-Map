# 10Alytics Track 1 (Health) — Analytical EDA Report

> **Synthetic Data Notice:** Source: 10Alytics Track 1 Synthetic Dataset (2018–2024). Simulated for training; do not cite as real-world evidence.

## Dataset Verification & Data Quality
- **Countries:** 32 | **Quarters:** 28 (`2018 Q1` to `2024 Q4`) | **Health System Regions:** 212
- **Quarterly Performance Rows:** 5,936 | **Missing values:** 0
- **Annual Workforce Survey Rows:** 1,484 | **Missing values:** 0

## 1. The Pandemic Shock in Acute Care
| pandemic_phase | icu_occupancy_pct | ed_4hr_pct | respiratory_illness_pct |
| --- | --- | --- | --- |
| Pre-Pandemic | 72.31 | 81.09 | 8.88 |
| Acute Pandemic | 81.81 | 77.43 | 10.69 |
| Recovery | 76.28 | 65.09 | 9.38 |
| Post-Pandemic | 72.15 | 70.28 | 8.86 |

- **ICU Occupancy Surge:** Global mean ICU occupancy rose from **72.31%** (Pre-Pandemic) to **81.81%** (Acute Pandemic, **+9.50 pp**). Largest country rises: Egypt (+19.86 pp), Nigeria (+18.35 pp), Netherlands (+17.05 pp); smallest changes: China (+3.49 pp), New Zealand (+3.16 pp), Australia (+0.49 pp).
- **ED 4-Hour Trough:** Mean ED 4-hour performance dropped lowest in **2022 Q3** (Recovery) at **64.64%** (down from Pre-Pandemic mean **81.09%**).
- **Respiratory Illness:** Peaked in **2021 Q1** at **11.20%** (vs Pre-Pandemic **8.88%**). By Post-Pandemic (`2023 Q1–2024 Q4`) it averaged **8.86%** (-0.02 pp vs Pre-Pandemic).

## 2. Elective Backlog & Recovery
- **2019 vs 2021 Overall:** Mean elective wait increased from **9.02 weeks** (2019) to **16.98 weeks** (2021, **+7.96 weeks**).
- **Country Movement Buckets (2019 → 2021):** <=0 wks (improved/flat): **0 countries**, 0–2 wks increase: **1 countries**, 2–5 wks increase: **5 countries**, >5 wks increase: **26 countries**.
- **Top 5 Largest Increases (2019 → 2021):** France (+21.58w), Netherlands (+13.68w), Germany (+13.46w), South Africa (+13.44w), Türkiye (+12.92w).
- **Nordics + Germany (`2022 Q1` → `2024 Q4`):** Sweden: 11.8w → 8.4w (-3.3w), Norway: 10.4w → 7.5w (-2.9w), Denmark: 11.8w → 8.9w (-2.9w), Finland: 10.8w → 8.6w (-2.2w), Germany: 14.6w → 9.1w (-5.5w).

**UK vs EU Elective Wait Weeks (Year by Year):**

| year | UK | EU_Mean | UK_vs_2019_delta |
| --- | --- | --- | --- |
| 2018 | 7.75 | 8.91 | -0.05 |
| 2019 | 7.8 | 8.92 | 0.0 |
| 2020 | 11.91 | 13.4 | 4.11 |
| 2021 | 13.85 | 19.2 | 6.05 |
| 2022 | 15.08 | 14.89 | 7.28 |
| 2023 | 15.76 | 12.6 | 7.96 |
| 2024 | 15.49 | 11.49 | 7.69 |

## 3. Health Spending (UK vs EU)
- **Full-Period Mean (2018–2024):** UK averaged **$4,781/person/yr** vs EU members' mean of **$5,537/person/yr** (difference: **$-756**).

| year | UK_USD | EU_Mean_USD | UK_minus_EU_USD |
| --- | --- | --- | --- |
| 2018 | 4295.0 | 4975.0 | -680.0 |
| 2019 | 4437.0 | 5157.0 | -720.0 |
| 2020 | 4605.0 | 5336.0 | -731.0 |
| 2021 | 4773.0 | 5519.0 | -746.0 |
| 2022 | 4925.0 | 5729.0 | -804.0 |
| 2023 | 5126.0 | 5918.0 | -792.0 |
| 2024 | 5307.0 | 6126.0 | -819.0 |

## 4. Workforce Under Strain
- **Burnout Peak:** Global mean staff burnout peaked in **2022** at **72.26 / 100** (up from **58.06** in 2018; standing at **63.68** in 2024).
- **Vacancy vs Burnout Relationship:** Across all `1,484` region-year observations, vacancy rate and burnout index show Pearson correlation **`r = 0.580`** (linear slope `1.17` burnout points per 1 pp vacancy increase).
- **Post-2022 Burnout Change (2022 → 2024):** UK changed from **74.10** to **69.85** (**-4.25**); other high-income countries changed from **72.22** to **63.42** (**-8.80**).

| survey_year | UK_Vacancy_Pct | EU_Vacancy_Pct | UK_Burnout | Other_HI_Burnout |
| --- | --- | --- | --- | --- |
| 2018 | 9.22 | 6.3 | 59.33 | 58.06 |
| 2019 | 9.92 | 6.54 | 61.87 | 59.87 |
| 2020 | 12.2 | 7.58 | 67.66 | 65.57 |
| 2021 | 14.65 | 8.98 | 70.77 | 69.47 |
| 2022 | 16.68 | 9.68 | 74.1 | 72.22 |
| 2023 | 14.36 | 8.49 | 72.18 | 67.43 |
| 2024 | 13.59 | 7.16 | 69.85 | 63.42 |

## 5. Long-Running Disease Trends
- **Cardiovascular Prevalence (crude all-age %):** Highest in European Region (`10.32%` in 2018 → `11.21%` in 2024) and Western Pacific (`8.84%` → `9.68%`), reflecting older population structures because the metric is **not age-standardised**.
- **Diabetes Prevalence (age-adjusted %):** Steady upward drift across regions (2018 → 2024): African Region: 4.44% → 5.18%; Eastern Mediterranean Region: 20.82% → 21.48%; European Region: 6.16% → 6.85%; Region of the Americas: 10.51% → 11.18%; South-East Asia Region: 9.72% → 10.49%; Western Pacific Region: 6.99% → 7.71%.
- **Recorded Cancer Incidence (High vs Low Income):** High-income countries rose from **664.9** (2018) to **688.5** per 100k (2024), vs Low-income **77.1** → **68.4** per 100k. **Critical Method Caveat:** Lower *recorded* incidence in low-income systems reflects both younger demographics (crude rate) **and** under-diagnosis / limited screening & registry coverage, not necessarily lower true biological risk.

## 6. African Region Baseline (2024 Snapshot — Context for Pharma Map)
| country_name | beds_per_1000 | icu_occupancy_pct | elective_wait_weeks | health_spend_per_capita_usd |
| --- | --- | --- | --- | --- |
| Ethiopia | 0.26 | 67.94 | 15.06 | 29.69 |
| Kenya | 1.35 | 71.57 | 14.05 | 93.81 |
| Malawi | 1.19 | 57.98 | 14.44 | 46.56 |
| Nigeria | 0.48 | 66.03 | 14.07 | 80.19 |
| Rwanda | 0.59 | 57.15 | 10.71 | 53.88 |
| South Africa | 2.1 | 73.66 | 18.66 | 681.38 |
| Uganda | 0.47 | 63.76 | 14.89 | 39.56 |

*Why this connects to Pharma Map:* When beds per 1,000, clinical staffing, and per-capita spending are constrained—or when ICU occupancy and burnout spike—preventing medicine expiry waste and blind over-procurement directly frees budget and protects essential treatment continuity.