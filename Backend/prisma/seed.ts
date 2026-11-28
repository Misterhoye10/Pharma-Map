import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const daysFromNow = (days: number): Date => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};

async function main() {
  console.log('Seeding Pharma Map operational demo data (clearly labelled isSeedDemo=true)...');

  const passwordHash = await bcrypt.hash('DemoPass123!', 10);

  const [adminUser, stockOfficer, procurementOfficer, providerUser] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@pharmamap.demo' },
      update: {},
      create: {
        name: 'Platform Admin (Demo)',
        email: 'admin@pharmamap.demo',
        passwordHash,
        globalRole: 'admin',
      },
    }),
    prisma.user.upsert({
      where: { email: 'stock@pharmamap.demo' },
      update: {},
      create: {
        name: 'Adaeze Okafor (Stock Officer)',
        email: 'stock@pharmamap.demo',
        passwordHash,
        globalRole: 'user',
      },
    }),
    prisma.user.upsert({
      where: { email: 'procurement@pharmamap.demo' },
      update: {},
      create: {
        name: 'Chidi Bello (Procurement)',
        email: 'procurement@pharmamap.demo',
        passwordHash,
        globalRole: 'user',
      },
    }),
    prisma.user.upsert({
      where: { email: 'provider@pharmamap.demo' },
      update: {},
      create: {
        name: 'Dr. Tunde Adeyemi (Provider)',
        email: 'provider@pharmamap.demo',
        passwordHash,
        globalRole: 'user',
      },
    }),
  ]);

  const lagosClinic = await prisma.facility.upsert({
    where: { id: 'demo-facility-lagos-1' },
    update: {},
    create: {
      id: 'demo-facility-lagos-1',
      name: 'Ikeja Central Community Pharmacy (Demo)',
      type: 'pharmacy',
      address: '14 Obafemi Awolowo Way, Ikeja, Lagos',
      country: 'Nigeria',
      region: 'Lagos',
      phone: '+234-800-000-0101',
      latitude: 6.6018,
      longitude: 3.3515,
      verificationStatus: 'verified',
      timezone: 'Africa/Lagos',
      isSeedDemo: true,
      lastInventoryAt: new Date(),
    },
  });

  const abujaClinic = await prisma.facility.upsert({
    where: { id: 'demo-facility-abuja-2' },
    update: {},
    create: {
      id: 'demo-facility-abuja-2',
      name: 'Wuse District Health Clinic (Demo)',
      type: 'clinic',
      address: '28 Aminu Kano Crescent, Wuse II, Abuja',
      country: 'Nigeria',
      region: 'FCT',
      phone: '+234-800-000-0202',
      latitude: 9.0765,
      longitude: 7.4793,
      verificationStatus: 'verified',
      timezone: 'Africa/Lagos',
      isSeedDemo: true,
      lastInventoryAt: new Date(),
    },
  });

  const memberships = [
    { userId: stockOfficer.id, facilityId: lagosClinic.id, role: 'stock_officer' as const },
    {
      userId: procurementOfficer.id,
      facilityId: lagosClinic.id,
      role: 'procurement_officer' as const,
    },
    { userId: providerUser.id, facilityId: lagosClinic.id, role: 'provider' as const },
    { userId: adminUser.id, facilityId: lagosClinic.id, role: 'facility_manager' as const },
    { userId: stockOfficer.id, facilityId: abujaClinic.id, role: 'stock_officer' as const },
  ];

  for (const m of memberships) {
    await prisma.facilityMember.upsert({
      where: { userId_facilityId: { userId: m.userId, facilityId: m.facilityId } },
      update: { role: m.role, status: 'active' },
      create: { ...m, status: 'active' },
    });
  }

  const amoxicillin = await prisma.medicine.upsert({
    where: { id: 'demo-med-amox-500' },
    update: {},
    create: {
      id: 'demo-med-amox-500',
      genericName: 'Amoxicillin',
      brand: 'Amoxil',
      strength: '500 mg',
      dosageForm: 'capsule',
      unit: 'capsule',
      productCode: 'DEMO-AMOX-500',
      isSeedDemo: true,
    },
  });

  const paracetamol = await prisma.medicine.upsert({
    where: { id: 'demo-med-para-500' },
    update: {},
    create: {
      id: 'demo-med-para-500',
      genericName: 'Paracetamol',
      brand: 'Panadol',
      strength: '500 mg',
      dosageForm: 'tablet',
      unit: 'tablet',
      productCode: 'DEMO-PARA-500',
      isSeedDemo: true,
    },
  });

  const ors = await prisma.medicine.upsert({
    where: { id: 'demo-med-ors-20' },
    update: {},
    create: {
      id: 'demo-med-ors-20',
      genericName: 'Oral rehydration salts',
      strength: '20.5 g',
      dosageForm: 'sachet',
      unit: 'sachet',
      productCode: 'DEMO-ORS-20',
      isSeedDemo: true,
    },
  });

  const policies = [
    {
      facilityId: lagosClinic.id,
      medicineId: amoxicillin.id,
      minStock: 200,
      targetStock: 600,
      maxStock: 800,
      safetyStock: 80,
      leadTimeDays: 7,
    },
    {
      facilityId: lagosClinic.id,
      medicineId: paracetamol.id,
      minStock: 500,
      targetStock: 1500,
      maxStock: 2000,
      safetyStock: 200,
      leadTimeDays: 5,
    },
    {
      facilityId: lagosClinic.id,
      medicineId: ors.id,
      minStock: 100,
      targetStock: 350,
      maxStock: 500,
      safetyStock: 40,
      leadTimeDays: 7,
    },
  ];

  for (const p of policies) {
    await prisma.stockPolicy.upsert({
      where: {
        facilityId_medicineId: { facilityId: p.facilityId, medicineId: p.medicineId },
      },
      update: p,
      create: p,
    });
  }

  const demoBatches = [
    {
      id: 'demo-batch-1',
      facilityId: lagosClinic.id,
      medicineId: amoxicillin.id,
      batchNumber: 'DEMO-001',
      quantity: 120,
      expiryDate: daysFromNow(25),
      unitCost: 0.15,
      status: 'available' as const,
      isSeedDemo: true,
    },
    {
      id: 'demo-batch-2',
      facilityId: lagosClinic.id,
      medicineId: paracetamol.id,
      batchNumber: 'DEMO-002',
      quantity: 1400,
      expiryDate: daysFromNow(300),
      unitCost: 0.04,
      status: 'available' as const,
      isSeedDemo: true,
    },
    {
      id: 'demo-batch-3',
      facilityId: lagosClinic.id,
      medicineId: ors.id,
      batchNumber: 'DEMO-003',
      quantity: 60,
      expiryDate: daysFromNow(75),
      unitCost: 0.25,
      status: 'available' as const,
      isSeedDemo: true,
    },
    {
      id: 'demo-batch-4',
      facilityId: lagosClinic.id,
      medicineId: ors.id,
      batchNumber: 'DEMO-004',
      quantity: 15,
      expiryDate: daysFromNow(-3),
      unitCost: 0.25,
      status: 'expired' as const,
      isSeedDemo: true,
    },
    {
      id: 'demo-batch-5',
      facilityId: abujaClinic.id,
      medicineId: amoxicillin.id,
      batchNumber: 'ABJ-001',
      quantity: 450,
      expiryDate: daysFromNow(210),
      unitCost: 0.14,
      status: 'available' as const,
      isSeedDemo: true,
    },
  ];

  for (const b of demoBatches) {
    const created = await prisma.inventoryBatch.upsert({
      where: {
        facilityId_medicineId_batchNumber: {
          facilityId: b.facilityId,
          medicineId: b.medicineId,
          batchNumber: b.batchNumber,
        },
      },
      update: {},
      create: b,
    });

    const txCount = await prisma.inventoryTransaction.count({ where: { batchId: created.id } });
    if (txCount === 0) {
      await prisma.inventoryTransaction.create({
        data: {
          batchId: created.id,
          actorId: stockOfficer.id,
          type: 'received',
          quantityDelta: created.quantity,
          reason: 'Demo seed stock receipt',
          reference: created.batchNumber,
        },
      });
    }
  }

  // Create one future appointment slot for demo
  const slotStart = new Date(Date.now() + 86_400_000);
  slotStart.setUTCMinutes(0, 0, 0);
  const slotEnd = new Date(slotStart.getTime() + 30 * 60_000);

  await prisma.appointmentSlot.upsert({
    where: { id: 'demo-slot-1' },
    update: {},
    create: {
      id: 'demo-slot-1',
      facilityId: lagosClinic.id,
      providerId: providerUser.id,
      service: 'General Consultation & Medication Review',
      startsAt: slotStart,
      endsAt: slotEnd,
      capacity: 3,
      status: 'open',
    },
  });

  console.log('Seed complete. Demo logins (password: DemoPass123!):');
  console.log(' - admin@pharmamap.demo');
  console.log(' - stock@pharmamap.demo');
  console.log(' - procurement@pharmamap.demo');
  console.log(' - provider@pharmamap.demo');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
