import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const DATA_DIR = path.resolve(process.cwd(), '..', 'data');

function parseCsv(fileName: string): Array<Record<string, string>> {
  const fullPath = path.join(DATA_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing dataset file: ${fullPath}`);
  }
  const raw = fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = lines[0].split(',').map((h) => h.trim());

  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = (values[idx] ?? '').trim();
    });
    return record;
  });
}

const toBool = (v: string) => v.toUpperCase() === 'TRUE';

async function main() {
  console.log(`Importing 10Alytics synthetic dataset from ${DATA_DIR}...`);

  const countries = parseCsv('country.csv').map((r) => ({
    countryId: Number(r.country_id),
    iso3: r.iso3,
    countryName: r.country_name,
    whoRegion: r.who_region,
    incomeGroup: r.income_group,
    isOecdMember: toBool(r.is_oecd_member),
    isEuMember: toBool(r.is_eu_member),
    healthcareModel: r.healthcare_model,
    populationMillions: Number(r.population_millions),
  }));

  const dates = parseCsv('date.csv').map((r) => ({
    dateId: Number(r.date_id),
    quarterStartDate: new Date(`${r.quarter_start_date}T00:00:00.000Z`),
    quarterEndDate: new Date(`${r.quarter_end_date}T00:00:00.000Z`),
    year: Number(r.year),
    quarter: Number(r.quarter),
    yearQuarter: r.year_quarter,
    ukFiscalYear: r.uk_fiscal_year,
    pandemicPhase: r.pandemic_phase,
    isAcutePandemic: toBool(r.is_acute_pandemic),
  }));

  const healthSystems = parseCsv('health_system.csv').map((r) => ({
    systemId: Number(r.system_id),
    countryId: Number(r.country_id),
    systemCode: r.system_code,
    systemName: r.system_name,
    areaType: r.area_type,
    populationThousands: Number(r.population_thousands),
    hospitalsCount: Number(r.hospitals_count),
  }));

  const perfRows = parseCsv('fact_health_performance.csv').map((r) => ({
    perfId: Number(r.perf_id),
    systemId: Number(r.system_id),
    countryId: Number(r.country_id),
    dateId: Number(r.date_id),
    bedsPer1000: Number(r.beds_per_1000),
    icuOccupancyPct: Number(r.icu_occupancy_pct),
    ed4hrPct: Number(r.ed_4hr_pct),
    electiveWaitWeeks: Number(r.elective_wait_weeks),
    excessMortalityPer100k: Number(r.excess_mortality_per_100k),
    mortalityPer1000: Number(r.mortality_per_1000),
    readmission30dPct: Number(r.readmission_30d_pct),
    avgLengthOfStayDays: Number(r.avg_length_of_stay_days),
    cardiovascularPrevalencePct: Number(r.cardiovascular_prevalence_pct),
    diabetesPrevalencePct: Number(r.diabetes_prevalence_pct),
    cancerIncidencePer100k: Number(r.cancer_incidence_per_100k),
    respiratoryIllnessPct: Number(r.respiratory_illness_pct),
    healthSpendPerCapitaUsd: Number(r.health_spend_per_capita_usd),
  }));

  const workforceRows = parseCsv('workforce.csv').map((r) => ({
    workforceId: Number(r.workforce_id),
    systemId: Number(r.system_id),
    countryId: Number(r.country_id),
    dateId: Number(r.date_id),
    surveyYear: Number(r.survey_year),
    doctorsPer1000: Number(r.doctors_per_1000),
    nursesPer1000: Number(r.nurses_per_1000),
    vacancyRatePct: Number(r.vacancy_rate_pct),
    burnoutIndex: Number(r.burnout_index),
    internationalRecruitPct: Number(r.international_recruit_pct),
  }));

  await prisma.$transaction(
    async (tx) => {
      await tx.datasetWorkforce.deleteMany();
      await tx.datasetHealthPerformance.deleteMany();
      await tx.datasetHealthSystem.deleteMany();
      await tx.datasetDate.deleteMany();
      await tx.datasetCountry.deleteMany();

      await tx.datasetCountry.createMany({ data: countries });
      await tx.datasetDate.createMany({ data: dates });
      await tx.datasetHealthSystem.createMany({ data: healthSystems });

      for (let i = 0; i < perfRows.length; i += 1000) {
        await tx.datasetHealthPerformance.createMany({ data: perfRows.slice(i, i + 1000) });
      }
      for (let i = 0; i < workforceRows.length; i += 1000) {
        await tx.datasetWorkforce.createMany({ data: workforceRows.slice(i, i + 1000) });
      }
    },
    { maxWait: 15_000, timeout: 120_000 },
  );

  console.log(
    `Imported ${countries.length} countries, ${dates.length} dates, ${healthSystems.length} health systems, ${perfRows.length} performance rows, ${workforceRows.length} workforce rows.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
