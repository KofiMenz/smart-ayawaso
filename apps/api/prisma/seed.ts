import 'dotenv/config';
import { PrismaClient, Role, RecordStatus, BillStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'DemoPassw0rd!2026';

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const mkUser = (email: string, fullName: string, role: Role, extra: object = {}) =>
    prisma.user.upsert({
      where: { email },
      update: { fullName, role, ...extra },
      create: { email, fullName, role, passwordHash, ...extra }
    });

  const admin = await mkUser('admin@ayawaso.demo', 'Demo Administrator', Role.SUPER_ADMIN);
  const finance = await mkUser('finance@ayawaso.demo', 'Efua Larbi', Role.FINANCE);
  const revenue = await mkUser('revenue@ayawaso.demo', 'Kojo Annan', Role.REVENUE_OFFICER);
  const citizen = await mkUser('citizen@ayawaso.demo', 'Kofi Mensah', Role.CITIZEN, { phone: '0244000001', area: 'Nima' });
  const businessUser = await mkUser('business@ayawaso.demo', 'Amina Foods', Role.ASSEMBLY_MEMBER, { phone: '0244000002', area: 'Nima' });
  const officer1 = await mkUser('officer1@ayawaso.demo', 'Ama Osei', Role.FIELD_OFFICER, { phone: '0244000003', area: 'Nima' });
  const officer2 = await mkUser('officer2@ayawaso.demo', 'Yaw Boateng', Role.FIELD_OFFICER, { phone: '0244000004', area: 'Kanda' });
  const sanitation = await mkUser('sanitation@ayawaso.demo', 'Akosua Frimpong', Role.SANITATION_OFFICER);

  // Payer accounts mirroring the demo roles
  const citizenAccount = await prisma.payerAccount.upsert({
    where: { accountNo: 'AYA-CIT-01842' },
    update: {},
    create: { accountNo: 'AYA-CIT-01842', name: 'Kofi Mensah', type: 'CITIZEN', phone: '0244000001', area: 'Nima', userId: citizen.id }
  });
  const businessAccount = await prisma.payerAccount.upsert({
    where: { accountNo: 'AYA-BIZ-00482' },
    update: {},
    create: { accountNo: 'AYA-BIZ-00482', name: 'Amina Foods', type: 'BUSINESS', phone: '0244000002', area: 'Nima', userId: businessUser.id }
  });

  const bills = [
    { reference: 'BILL-2026-0001', accountId: citizenAccount.id, category: 'Property rates', description: 'Annual property rate · Nima residential', amountPesewas: 1850000, status: BillStatus.OUTSTANDING, dueDate: new Date('2026-12-31') },
    { reference: 'BILL-2026-0002', accountId: citizenAccount.id, category: 'Waste management levy', description: 'Monthly waste levy · Nima', amountPesewas: 45000, status: BillStatus.OUTSTANDING, dueDate: new Date('2026-12-20') },
    { reference: 'BILL-2026-0101', accountId: businessAccount.id, category: 'Business operating permit', description: 'Annual operating permit · Retail', amountPesewas: 25000, status: BillStatus.OUTSTANDING, dueDate: new Date('2027-01-15') },
    { reference: 'BILL-2026-0102', accountId: businessAccount.id, category: 'Signage & hoarding fee', description: 'Shopfront signage permit', amountPesewas: 12000, status: BillStatus.PAID, paidAt: new Date('2026-11-28'), dueDate: new Date('2026-11-30') }
  ];
  for (const b of bills) {
    await prisma.bill.upsert({ where: { reference: b.reference }, update: {}, create: b });
  }

  const businesses = [
    { businessNo: 'BIZ-0001', name: 'Amina Foods & Groceries', category: 'Retail', area: 'Nima', ownerName: 'Amina Foods', phone: '0244000002', status: RecordStatus.ACTIVE },
    { businessNo: 'BIZ-0002', name: 'Bright Star Pharmacy', category: 'Pharmacy', area: 'Kanda', ownerName: 'Yaw Mensah', status: RecordStatus.ACTIVE },
    { businessNo: 'BIZ-0003', name: 'Accra Tech Hub', category: 'Technology', area: 'North Ridge', ownerName: 'Efua Larbi', status: RecordStatus.PENDING }
  ];
  for (const b of businesses) {
    await prisma.business.upsert({ where: { businessNo: b.businessNo }, update: {}, create: b });
  }

  const issueData = [
    { reference: 'AF-SEED-001', title: 'Blocked drainage', description: 'Drainage choked with refuse behind the market.', area: 'Nima East', status: RecordStatus.OPEN, latitude: 5.5833, longitude: -0.196 },
    { reference: 'AF-SEED-002', title: 'Streetlight not working', description: 'Pole light out for two weeks near the lorry park.', area: 'Kanda', status: RecordStatus.ASSIGNED, assignedTo: officer1.fullName, latitude: 5.591, longitude: -0.202 },
    { reference: 'AF-SEED-003', title: 'Refuse collection missed', description: 'Weekly collection skipped this route.', area: 'North Ridge', status: RecordStatus.RESOLVED }
  ];
  for (const i of issueData) {
    const existing = await prisma.communityIssue.findUnique({ where: { reference: i.reference } });
    const row = existing ?? await prisma.communityIssue.create({ data: { ...i, reportedBy: citizen.id } });
    if (i.assignedTo && !existing) {
      await prisma.assignment.create({ data: { issueId: row.id, officerId: officer1.id, assignedById: admin.id } });
    }
  }

  await prisma.notification.upsert({
    where: { id: 'seed-notif-1' },
    update: {},
    create: { id: 'seed-notif-1', userId: officer1.id, title: 'New task assigned', body: 'You have been assigned "Streetlight not working" in Kanda.', read: false }
  }).catch(() => {});

  const announcements = [
    { title: 'Municipal town hall engagement', body: 'Residents are invited to participate in community consultation.', category: 'Community', eventDate: '14 Nov 2026' },
    { title: 'Sanitation and clean-up exercise', body: 'Community clean-up information and participation details.', category: 'Sanitation', eventDate: '12 Nov 2026' },
    { title: 'Business registration support', body: 'Information for local businesses on permits and registration.', category: 'Business', eventDate: '10 Nov 2026' }
  ];
  for (const a of announcements) {
    const exists = await prisma.announcement.findFirst({ where: { title: a.title } });
    if (!exists) await prisma.announcement.create({ data: a });
  }

  const existingPoll = await prisma.poll.findFirst({ where: { question: 'Which municipal service should Ayawaso improve first?' } });
  if (!existingPoll) {
    const poll = await prisma.poll.create({
      data: {
        question: 'Which municipal service should Ayawaso improve first?',
        options: { create: [{ label: 'Waste collection', votes: 42 }, { label: 'Street lighting', votes: 31 }, { label: 'Drainage repairs', votes: 27 }] }
      }
    });
    void poll;
  }

  const feedbackSeed = [
    { title: 'More recycling points', message: 'Add recycling bins near the market.', status: 'UNDER_REVIEW', authorId: citizen.id }
  ];
  for (const f of feedbackSeed) {
    const exists = await prisma.feedback.findFirst({ where: { title: f.title } });
    if (!exists) await prisma.feedback.create({ data: { ...f, createdAt: new Date('2026-11-10') } });
  }

  const schedule = [
    { day: 'Monday', areas: 'Nima and Maamobi', wasteType: 'Household waste', status: 'Scheduled' },
    { day: 'Tuesday', areas: 'Kanda and Ridge', wasteType: 'Commercial waste', status: 'Scheduled' },
    { day: 'Wednesday', areas: 'Pig Farm and Accra New Town', wasteType: 'Household waste', status: 'Scheduled' },
    { day: 'Thursday', areas: 'Dzorwulu and surrounding areas', wasteType: 'Public-area cleaning', status: 'Scheduled' },
    { day: 'Friday', areas: 'Nima and Kanda', wasteType: 'Market sanitation', status: 'Scheduled' }
  ];
  if ((await prisma.sanitationSchedule.count()) === 0) {
    await prisma.sanitationSchedule.createMany({ data: schedule });
  }

  console.log('Seed complete.');
  console.log(`Demo login: any seeded email + password "${DEMO_PASSWORD}"`);
  console.log('e.g. citizen@ayawaso.demo / business@ayawaso.demo / officer1@ayawaso.demo / admin@ayawaso.demo');
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
