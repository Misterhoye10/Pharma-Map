"""
10Alytics Global Hackathon — Track 1 (Health Track) EDA & Analytical Report Generator
Reads the 5 CSV files in ../data/ and produces:
  - analysis/charts/*.png (with mandatory synthetic-data footer)
  - analysis/EDA_REPORT.md (exact measured numbers + method notes + insights)
"""

from pathlib import Path
import os
import tempfile
import numpy as np
import pandas as pd

os.environ.setdefault("MPLCONFIGDIR", str(Path(tempfile.gettempdir()) / "mplconfig"))
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
OUT_DIR = Path(__file__).resolve().parent
CHARTS_DIR = OUT_DIR / "charts"
CHARTS_DIR.mkdir(parents=True, exist_ok=True)

SYNTHETIC_FOOTER = (
    "Source: 10Alytics Track 1 Synthetic Dataset (2018–2024). Simulated for training; "
    "do not cite as real-world evidence."
)

plt.rcParams.update(
    {
        "figure.dpi": 150,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "grid.alpha": 0.25,
        "font.size": 10,
    }
)


def load_tables():
    country = pd.read_csv(DATA_DIR / "country.csv", encoding="utf-8-sig")
    date = pd.read_csv(DATA_DIR / "date.csv", encoding="utf-8-sig")
    system = pd.read_csv(DATA_DIR / "health_system.csv", encoding="utf-8-sig")
    perf = pd.read_csv(DATA_DIR / "fact_health_performance.csv", encoding="utf-8-sig")
    workforce = pd.read_csv(DATA_DIR / "workforce.csv", encoding="utf-8-sig")

    # Join fact tables to dimensions using direct country_id & date_id (avoiding ambiguous double path)
    df_perf = (
        perf.merge(country, on="country_id", how="left")
        .merge(date, on="date_id", how="left")
        .merge(system[["system_id", "system_code", "system_name", "area_type", "population_thousands", "hospitals_count"]], on="system_id", how="left")
    )
    df_wf = (
        workforce.merge(country, on="country_id", how="left")
        .merge(date, on="date_id", how="left")
        .merge(system[["system_id", "system_code", "system_name", "area_type", "population_thousands", "hospitals_count"]], on="system_id", how="left")
    )
    return country, date, system, df_perf, df_wf


def df_to_md(df: pd.DataFrame) -> str:
    idx_name = df.index.name or "index"
    cols = [str(idx_name)] + [str(c) for c in df.columns]
    header = "| " + " | ".join(cols) + " |"
    sep = "| " + " | ".join(["---"] * len(cols)) + " |"
    rows = []
    for idx, row in df.iterrows():
        vals = [str(idx)] + [str(row[c]) for c in df.columns]
        rows.append("| " + " | ".join(vals) + " |")
    return "\n".join([header, sep, *rows])


def save_fig(fig, filename: str):
    fig.text(0.5, 0.01, SYNTHETIC_FOOTER, ha="center", fontsize=8, color="#555555", style="italic")
    fig.tight_layout(rect=[0, 0.035, 1, 1])
    fig.savefig(CHARTS_DIR / filename)
    plt.close(fig)


def main():
    country, date, system, df_perf, df_wf = load_tables()
    lines = []

    def add(text=""):
        lines.append(text)

    add("# 10Alytics Track 1 (Health) — Analytical EDA Report")
    add("")
    add(f"> **Synthetic Data Notice:** {SYNTHETIC_FOOTER}")
    add("")
    add("## Dataset Verification & Data Quality")
    add(f"- **Countries:** {len(country)} | **Quarters:** {len(date)} (`{date['year_quarter'].min()}` to `{date['year_quarter'].max()}`) | **Health System Regions:** {len(system)}")
    add(f"- **Quarterly Performance Rows:** {len(df_perf):,} | **Missing values:** {int(df_perf.isna().sum().sum())}")
    add(f"- **Annual Workforce Survey Rows:** {len(df_wf):,} | **Missing values:** {int(df_wf.isna().sum().sum())}")
    add("")

    # ==========================================================
    # 1. THE PANDEMIC SHOCK IN ACUTE CARE
    # ==========================================================
    phase_order = ["Pre-Pandemic", "Acute Pandemic", "Recovery", "Post-Pandemic"]
    phase_stats = (
        df_perf.groupby("pandemic_phase")[["icu_occupancy_pct", "ed_4hr_pct", "respiratory_illness_pct"]]
        .mean()
        .reindex(phase_order)
        .round(2)
    )

    icu_by_country_phase = (
        df_perf[df_perf["pandemic_phase"].isin(["Pre-Pandemic", "Acute Pandemic"])]
        .groupby(["country_name", "pandemic_phase"])["icu_occupancy_pct"]
        .mean()
        .unstack()
    )
    icu_by_country_phase["delta_pp"] = (
        icu_by_country_phase["Acute Pandemic"] - icu_by_country_phase["Pre-Pandemic"]
    ).round(2)
    icu_sorted = icu_by_country_phase.sort_values("delta_pp", ascending=False)

    q_series = (
        df_perf.groupby(["date_id", "year_quarter", "pandemic_phase"])[
            ["icu_occupancy_pct", "ed_4hr_pct", "respiratory_illness_pct"]
        ]
        .mean()
        .reset_index()
        .sort_values("date_id")
    )
    ed_min_row = q_series.loc[q_series["ed_4hr_pct"].idxmin()]
    resp_pre = phase_stats.loc["Pre-Pandemic", "respiratory_illness_pct"]
    resp_post = phase_stats.loc["Post-Pandemic", "respiratory_illness_pct"]
    resp_peak_row = q_series.loc[q_series["respiratory_illness_pct"].idxmax()]

    # Chart 1: Acute Care Trends
    fig, axes = plt.subplots(3, 1, figsize=(10, 9), sharex=True)
    x = np.arange(len(q_series))
    axes[0].plot(x, q_series["icu_occupancy_pct"], color="#0f766e", marker="o", ms=3.5, lw=2)
    axes[0].set_title("1A. Mean ICU Occupancy (%) by Quarter (32 Countries)")
    axes[0].set_ylabel("ICU Occupancy (%)")

    axes[1].plot(x, q_series["ed_4hr_pct"], color="#b45309", marker="o", ms=3.5, lw=2)
    axes[1].set_title("1B. Emergency Department 4-Hour Target Performance (%) by Quarter")
    axes[1].set_ylabel("ED <=4hr (%)")

    axes[2].plot(x, q_series["respiratory_illness_pct"], color="#be123c", marker="o", ms=3.5, lw=2)
    axes[2].axhline(resp_pre, color="#64748b", ls="--", lw=1, label=f"Pre-Pandemic mean ({resp_pre:.2f}%)")
    axes[2].legend(frameon=False)
    axes[2].set_title("1C. Recorded Respiratory Illness Consultation Share (%) by Quarter")
    axes[2].set_ylabel("Respiratory (%)")
    axes[2].set_xticks(x[::2])
    axes[2].set_xticklabels(q_series["year_quarter"].iloc[::2], rotation=45, ha="right")
    save_fig(fig, "01_acute_care_pandemic_shock.png")

    add("## 1. The Pandemic Shock in Acute Care")
    add(df_to_md(phase_stats))
    add("")
    add(f"- **ICU Occupancy Surge:** Global mean ICU occupancy rose from **{phase_stats.loc['Pre-Pandemic','icu_occupancy_pct']:.2f}%** (Pre-Pandemic) to **{phase_stats.loc['Acute Pandemic','icu_occupancy_pct']:.2f}%** (Acute Pandemic, **+{phase_stats.loc['Acute Pandemic','icu_occupancy_pct'] - phase_stats.loc['Pre-Pandemic','icu_occupancy_pct']:.2f} pp**). Largest country rises: " + ", ".join(f"{idx} (+{r['delta_pp']:.2f} pp)" for idx, r in icu_sorted.head(3).iterrows()) + "; smallest changes: " + ", ".join(f"{idx} ({r['delta_pp']:+.2f} pp)" for idx, r in icu_sorted.tail(3).iterrows()) + ".")
    add(f"- **ED 4-Hour Trough:** Mean ED 4-hour performance dropped lowest in **{ed_min_row['year_quarter']}** ({ed_min_row['pandemic_phase']}) at **{ed_min_row['ed_4hr_pct']:.2f}%** (down from Pre-Pandemic mean **{phase_stats.loc['Pre-Pandemic','ed_4hr_pct']:.2f}%**).")
    add(f"- **Respiratory Illness:** Peaked in **{resp_peak_row['year_quarter']}** at **{resp_peak_row['respiratory_illness_pct']:.2f}%** (vs Pre-Pandemic **{resp_pre:.2f}%**). By Post-Pandemic (`2023 Q1–2024 Q4`) it averaged **{resp_post:.2f}%** ({resp_post - resp_pre:+.2f} pp vs Pre-Pandemic).")
    add("")

    # ==========================================================
    # 2. THE ELECTIVE BACKLOG & WHO RECOVERED
    # ==========================================================
    waits_19_21 = (
        df_perf[df_perf["year"].isin([2019, 2021])]
        .groupby(["country_name", "year"])["elective_wait_weeks"]
        .mean()
        .unstack()
    )
    waits_19_21["delta_weeks"] = (waits_19_21[2021] - waits_19_21[2019]).round(2)
    overall_19 = df_perf[df_perf["year"] == 2019]["elective_wait_weeks"].mean()
    overall_21 = df_perf[df_perf["year"] == 2021]["elective_wait_weeks"].mean()

    bins = [-999, 0, 2, 5, 999]
    labels = ["<=0 wks (improved/flat)", "0–2 wks increase", "2–5 wks increase", ">5 wks increase"]
    wait_buckets = pd.cut(waits_19_21["delta_weeks"], bins=bins, labels=labels).value_counts().reindex(labels, fill_value=0)

    nordic_de = ["Sweden", "Norway", "Denmark", "Finland", "Germany"]
    nordic_post = (
        df_perf[(df_perf["country_name"].isin(nordic_de)) & (df_perf["year"] >= 2022)]
        .groupby(["date_id", "year_quarter", "country_name"])["elective_wait_weeks"]
        .mean()
        .unstack()
        .reset_index()
        .sort_values("date_id")
    )

    uk_vs_eu_waits = pd.DataFrame(
        {
            "UK": df_perf[df_perf["country_name"] == "United Kingdom"].groupby("year")["elective_wait_weeks"].mean(),
            "EU_Mean": df_perf[df_perf["is_eu_member"] == True].groupby("year")["elective_wait_weeks"].mean(),
        }
    ).round(2)
    uk_2019_wait = uk_vs_eu_waits.loc[2019, "UK"]
    uk_vs_eu_waits["UK_vs_2019_delta"] = (uk_vs_eu_waits["UK"] - uk_2019_wait).round(2)

    # Chart 2: Elective Backlog
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.8))
    x2 = np.arange(len(nordic_post))
    for c in nordic_de:
        ax1.plot(x2, nordic_post[c], marker="o", ms=3, lw=1.8, label=c)
    ax1.set_title("2A. Elective Wait Weeks Post-2021 (Nordics + Germany)")
    ax1.set_ylabel("Median Wait (weeks)")
    ax1.set_xticks(x2[::2])
    ax1.set_xticklabels(nordic_post["year_quarter"].iloc[::2], rotation=45, ha="right")
    ax1.legend(frameon=False, fontsize=8)

    yrs = uk_vs_eu_waits.index
    ax2.plot(yrs, uk_vs_eu_waits["UK"], marker="o", lw=2.2, color="#0f766e", label="United Kingdom")
    ax2.plot(yrs, uk_vs_eu_waits["EU_Mean"], marker="s", lw=2.2, color="#1d4ed8", label="EU Members Mean")
    ax2.axhline(uk_2019_wait, ls="--", color="#64748b", lw=1, label=f"UK 2019 baseline ({uk_2019_wait:.2f}w)")
    ax2.set_title("2B. UK vs EU Elective Wait Weeks (2018–2024)")
    ax2.set_ylabel("Median Wait (weeks)")
    ax2.legend(frameon=False, fontsize=8)
    save_fig(fig, "02_elective_backlog_recovery.png")

    add("## 2. Elective Backlog & Recovery")
    add(f"- **2019 vs 2021 Overall:** Mean elective wait increased from **{overall_19:.2f} weeks** (2019) to **{overall_21:.2f} weeks** (2021, **+{overall_21 - overall_19:.2f} weeks**).")
    add("- **Country Movement Buckets (2019 → 2021):** " + ", ".join(f"{k}: **{v} countries**" for k, v in wait_buckets.items()) + ".")
    add("- **Top 5 Largest Increases (2019 → 2021):** " + ", ".join(f"{idx} (+{r['delta_weeks']:.2f}w)" for idx, r in waits_19_21.sort_values("delta_weeks", ascending=False).head(5).iterrows()) + ".")
    add(f"- **Nordics + Germany (`2022 Q1` → `2024 Q4`):** " + ", ".join(f"{c}: {nordic_post[c].iloc[0]:.1f}w → {nordic_post[c].iloc[-1]:.1f}w ({nordic_post[c].iloc[-1] - nordic_post[c].iloc[0]:+.1f}w)" for c in nordic_de) + ".")
    add("")
    add("**UK vs EU Elective Wait Weeks (Year by Year):**")
    add("")
    add(df_to_md(uk_vs_eu_waits))
    add("")

    # ==========================================================
    # 3. HEALTH SPENDING (UK VS EU)
    # ==========================================================
    spend_yr = pd.DataFrame(
        {
            "UK_USD": df_perf[df_perf["country_name"] == "United Kingdom"].groupby("year")["health_spend_per_capita_usd"].mean(),
            "EU_Mean_USD": df_perf[df_perf["is_eu_member"] == True].groupby("year")["health_spend_per_capita_usd"].mean(),
        }
    ).round(0)
    spend_yr["UK_minus_EU_USD"] = (spend_yr["UK_USD"] - spend_yr["EU_Mean_USD"]).round(0)
    uk_spend_all = df_perf[df_perf["country_name"] == "United Kingdom"]["health_spend_per_capita_usd"].mean()
    eu_spend_all = df_perf[df_perf["is_eu_member"] == True]["health_spend_per_capita_usd"].mean()

    fig, ax = plt.subplots(figsize=(8.5, 4.3))
    w = 0.36
    x_yr = np.arange(len(spend_yr))
    ax.bar(x_yr - w / 2, spend_yr["UK_USD"], width=w, color="#0f766e", label="United Kingdom")
    ax.bar(x_yr + w / 2, spend_yr["EU_Mean_USD"], width=w, color="#1d4ed8", label="EU Members Mean")
    ax.set_xticks(x_yr)
    ax.set_xticklabels(spend_yr.index)
    ax.set_ylabel("USD per Capita (Annualised)")
    ax.set_title("3. Health Spending per Capita: United Kingdom vs EU Members (2018–2024)")
    ax.legend(frameon=False)
    save_fig(fig, "03_health_spending_uk_vs_eu.png")

    add("## 3. Health Spending (UK vs EU)")
    add(f"- **Full-Period Mean (2018–2024):** UK averaged **${uk_spend_all:,.0f}/person/yr** vs EU members' mean of **${eu_spend_all:,.0f}/person/yr** (difference: **${uk_spend_all - eu_spend_all:+,.0f}**).")
    add("")
    add(df_to_md(spend_yr))
    add("")

    # ==========================================================
    # 4. WORKFORCE UNDER STRAIN
    # ==========================================================
    wf_yearly = df_wf.groupby("survey_year")[["burnout_index", "vacancy_rate_pct", "doctors_per_1000", "nurses_per_1000"]].mean().round(2)
    burnout_peak_yr = int(wf_yearly["burnout_index"].idxmax())
    burnout_peak_val = wf_yearly.loc[burnout_peak_yr, "burnout_index"]
    corr_vac_burn = float(df_wf["vacancy_rate_pct"].corr(df_wf["burnout_index"]))
    slope, intercept = np.polyfit(df_wf["vacancy_rate_pct"], df_wf["burnout_index"], 1)

    vac_uk_eu = pd.DataFrame(
        {
            "UK_Vacancy_Pct": df_wf[df_wf["country_name"] == "United Kingdom"].groupby("survey_year")["vacancy_rate_pct"].mean(),
            "EU_Vacancy_Pct": df_wf[df_wf["is_eu_member"] == True].groupby("survey_year")["vacancy_rate_pct"].mean(),
            "UK_Burnout": df_wf[df_wf["country_name"] == "United Kingdom"].groupby("survey_year")["burnout_index"].mean(),
            "Other_HI_Burnout": df_wf[(df_wf["income_group"] == "High income") & (df_wf["country_name"] != "United Kingdom")].groupby("survey_year")["burnout_index"].mean(),
        }
    ).round(2)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.6))
    ax1.scatter(df_wf["vacancy_rate_pct"], df_wf["burnout_index"], alpha=0.28, s=14, color="#0f766e")
    x_line = np.linspace(df_wf["vacancy_rate_pct"].min(), df_wf["vacancy_rate_pct"].max(), 100)
    ax1.plot(x_line, slope * x_line + intercept, color="#be123c", lw=2, label=f"r = {corr_vac_burn:.2f} (slope {slope:.2f})")
    ax1.set_title("4A. Vacancy Rate (%) vs Burnout Index (All 1,484 Region-Years)")
    ax1.set_xlabel("Vacancy Rate (%)")
    ax1.set_ylabel("Burnout Index (0–100)")
    ax1.legend(frameon=False)

    ax2.plot(vac_uk_eu.index, vac_uk_eu["UK_Burnout"], marker="o", lw=2.2, color="#0f766e", label="UK Burnout")
    ax2.plot(vac_uk_eu.index, vac_uk_eu["Other_HI_Burnout"], marker="s", lw=2.2, color="#1d4ed8", label="Other High-Income Burnout")
    ax2.axvline(2022, ls="--", color="#64748b", lw=1, label="2022 baseline")
    ax2.set_title("4B. Staff Burnout Trend: UK vs Other High-Income (2018–2024)")
    ax2.set_ylabel("Burnout Index (0–100)")
    ax2.legend(frameon=False, fontsize=8)
    save_fig(fig, "04_workforce_strain.png")

    add("## 4. Workforce Under Strain")
    add(f"- **Burnout Peak:** Global mean staff burnout peaked in **{burnout_peak_yr}** at **{burnout_peak_val:.2f} / 100** (up from **{wf_yearly.loc[2018,'burnout_index']:.2f}** in 2018; standing at **{wf_yearly.loc[2024,'burnout_index']:.2f}** in 2024).")
    add(f"- **Vacancy vs Burnout Relationship:** Across all `{len(df_wf):,}` region-year observations, vacancy rate and burnout index show Pearson correlation **`r = {corr_vac_burn:.3f}`** (linear slope `{slope:.2f}` burnout points per 1 pp vacancy increase).")
    add(f"- **Post-2022 Burnout Change (2022 → 2024):** UK changed from **{vac_uk_eu.loc[2022,'UK_Burnout']:.2f}** to **{vac_uk_eu.loc[2024,'UK_Burnout']:.2f}** (**{vac_uk_eu.loc[2024,'UK_Burnout'] - vac_uk_eu.loc[2022,'UK_Burnout']:+.2f}**); other high-income countries changed from **{vac_uk_eu.loc[2022,'Other_HI_Burnout']:.2f}** to **{vac_uk_eu.loc[2024,'Other_HI_Burnout']:.2f}** (**{vac_uk_eu.loc[2024,'Other_HI_Burnout'] - vac_uk_eu.loc[2022,'Other_HI_Burnout']:+.2f}**).")
    add("")
    add(df_to_md(vac_uk_eu))
    add("")

    # ==========================================================
    # 5. LONG-RUNNING DISEASE TRENDS
    # ==========================================================
    cvd_reg = df_perf.groupby(["year", "who_region"])["cardiovascular_prevalence_pct"].mean().unstack().round(2)
    diab_reg = df_perf.groupby(["year", "who_region"])["diabetes_prevalence_pct"].mean().unstack().round(2)
    cancer_inc = df_perf[df_perf["income_group"].isin(["High income", "Low income"])].groupby(["year", "income_group"])["cancer_incidence_per_100k"].mean().unstack().round(1)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.6))
    for col in diab_reg.columns:
        ax1.plot(diab_reg.index, diab_reg[col], marker="o", ms=3, lw=1.7, label=col)
    ax1.set_title("5A. Age-Adjusted Diabetes Prevalence (%) by WHO Region")
    ax1.set_ylabel("Prevalence (%)")
    ax1.legend(frameon=False, fontsize=7)

    for col in cancer_inc.columns:
        ax2.plot(cancer_inc.index, cancer_inc[col], marker="o", lw=2.2, label=col)
    ax2.set_title("5B. Recorded Cancer Incidence (per 100k): High vs Low Income")
    ax2.set_ylabel("Recorded Cases / 100k / yr")
    ax2.legend(frameon=False)
    save_fig(fig, "05_disease_trends.png")

    add("## 5. Long-Running Disease Trends")
    add("- **Cardiovascular Prevalence (crude all-age %):** Highest in European Region (`{:.2f}%` in 2018 → `{:.2f}%` in 2024) and Western Pacific (`{:.2f}%` → `{:.2f}%`), reflecting older population structures because the metric is **not age-standardised**.".format(
        cvd_reg.loc[2018, "European Region"], cvd_reg.loc[2024, "European Region"],
        cvd_reg.loc[2018, "Western Pacific Region"], cvd_reg.loc[2024, "Western Pacific Region"],
    ))
    add("- **Diabetes Prevalence (age-adjusted %):** Steady upward drift across regions (2018 → 2024): " + "; ".join(f"{r}: {diab_reg.loc[2018, r]:.2f}% → {diab_reg.loc[2024, r]:.2f}%" for r in diab_reg.columns) + ".")
    add(f"- **Recorded Cancer Incidence (High vs Low Income):** High-income countries rose from **{cancer_inc.loc[2018,'High income']:.1f}** (2018) to **{cancer_inc.loc[2024,'High income']:.1f}** per 100k (2024), vs Low-income **{cancer_inc.loc[2018,'Low income']:.1f}** → **{cancer_inc.loc[2024,'Low income']:.1f}** per 100k. **Critical Method Caveat:** Lower *recorded* incidence in low-income systems reflects both younger demographics (crude rate) **and** under-diagnosis / limited screening & registry coverage, not necessarily lower true biological risk.")
    add("")

    # ==========================================================
    # 6. PHARMA MAP CONNECTION: AFRICAN REGION & CAPACITY BASELINE
    # ==========================================================
    africa_2024 = (
        df_perf[(df_perf["who_region"] == "African Region") & (df_perf["year"] == 2024)]
        .groupby("country_name")[["beds_per_1000", "icu_occupancy_pct", "elective_wait_weeks", "health_spend_per_capita_usd"]]
        .mean()
        .round(2)
    )
    add("## 6. African Region Baseline (2024 Snapshot — Context for Pharma Map)")
    add(df_to_md(africa_2024))
    add("")
    add("*Why this connects to Pharma Map:* When beds per 1,000, clinical staffing, and per-capita spending are constrained—or when ICU occupancy and burnout spike—preventing medicine expiry waste and blind over-procurement directly frees budget and protects essential treatment continuity.")

    report_path = OUT_DIR / "EDA_REPORT.md"
    report_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {report_path} and 5 charts in {CHARTS_DIR}")


if __name__ == "__main__":
    main()
