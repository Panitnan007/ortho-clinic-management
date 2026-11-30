import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { addMonths, buildSchedule, fromSatang, type Satang } from '../src/billing/installments.js';
import { allocatePayment, type DueItem } from '../src/billing/ledger.js';
import { dateOnly, satangOf } from '../src/common/money.js';

const prisma = new PrismaClient();
const hasher = new PasswordHasher();

async function seedUsers() {
  const passwordHash = await hasher.hash('password123');
  const users = [
    { username: 'admin', fullName: 'ผู้ดูแลระบบ', role: 'ADMIN' },
    { username: 'dentist1', fullName: 'ทพ. สมชาย รักฟัน', role: 'DENTIST' },
    { username: 'dentist2', fullName: 'ทพญ. สุดา ยิ้มสวย', role: 'DENTIST' },
    { username: 'staff', fullName: 'มาลี ใจดี', role: 'STAFF' },
  ] as const;
  for (const u of users) {
    await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: { ...u, passwordHash },
    });
  }
}

const PATIENTS = [
  { firstName: 'สมศรี', lastName: 'มีสุข', nickname: 'ศรี', birthDate: '2010-03-02', gender: 'F', phone: '0812345678', drugAllergies: 'Penicillin' },
  { firstName: 'ธนกร', lastName: 'ศรีสวัสดิ์', nickname: 'ต้น', birthDate: '2008-07-15', gender: 'M', phone: '0891112233' },
  { firstName: 'พิมพ์ชนก', lastName: 'วงศ์ไทย', nickname: 'พิมพ์', birthDate: '1999-11-20', gender: 'F', phone: '0865554433', email: 'pim@example.com' },
  { firstName: 'ณัฐวุฒิ', lastName: 'แก้วมณี', birthDate: '2012-01-08', gender: 'M', phone: '0927778899', drugAllergies: 'Aspirin, Ibuprofen' },
  { firstName: 'กมลชนก', lastName: 'บุญมา', nickname: 'แพรว', birthDate: '2005-05-30', gender: 'F', phone: '0634445566' },
  { firstName: 'ปวีณา', lastName: 'ทองดี', nickname: 'มิ้นท์', birthDate: '2003-09-12', gender: 'F', phone: '0956667788', email: 'mint.pv@example.com', address: '88/12 ซอยลาดพร้าว 71 แขวงลาดพร้าว เขตลาดพร้าว กรุงเทพฯ 10230' },
  { firstName: 'ภูมิ', lastName: 'ใจกล้า', birthDate: '2011-12-01', gender: 'M', phone: '0819990011', drugAllergies: 'Sulfa (ซัลฟา)', medicalNotes: 'ผู้ปกครอง: คุณวิไล ใจกล้า 081-999-0012' },
  { firstName: 'อรอุมา', lastName: 'แสงทอง', nickname: 'ออม', birthDate: '1995-04-18', gender: 'F', phone: '0842223344', medicalNotes: 'หอบหืด พกยาพ่นติดตัว' },
  { firstName: 'กิตติพัฒน์', lastName: 'เรืองศรี', nickname: 'กิต', birthDate: '2009-08-25', gender: 'M', phone: '0873334455' },
  { firstName: 'ชนิดา', lastName: 'พรหมมา', nickname: 'ดา', birthDate: '2000-02-14', gender: 'F', phone: '0618889900' },
];

/** HN is generated the same way the API does it, so seeded and new patients share one sequence. */
async function seedPatients() {
  if ((await prisma.patient.count()) > 0) return;
  for (const p of PATIENTS) {
    const counter = await prisma.counter.upsert({
      where: { key: 'HN' },
      create: { key: 'HN', value: 1 },
      update: { value: { increment: 1 } },
    });
    await prisma.patient.create({
      data: { ...p, hn: `HN${String(counter.value).padStart(6, '0')}`, birthDate: new Date(p.birthDate) },
    });
  }
}

/**
 * A patient-portal account for the demo: patient1 → ธนกร (HN000002), who has upcoming appointments,
 * overdue installments and receipts. Upsert, so it is also added to a database seeded before the portal existed.
 */
async function seedPortalAccount() {
  const patient = await prisma.patient.findUnique({ where: { hn: 'HN000002' } });
  if (!patient) return;
  await prisma.user.upsert({
    where: { username: 'patient1' },
    update: {},
    create: { username: 'patient1', fullName: `${patient.firstName} ${patient.lastName}`, role: 'PATIENT', patientId: patient.id, passwordHash: await hasher.hash('password123') },
  });
}

// ─── Appointments around "today", so the calendar and dashboard always have something to show ───

/** YYYY-MM-DD in Bangkok, `offset` days from today */
function bangkokDate(offset: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
const at = (date: string, hm: string) => new Date(`${date}T${hm}:00+07:00`);
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

const REASONS = ['ปรับลวดประจำเดือน', 'เปลี่ยนยางดึงฟัน', 'ตรวจความคืบหน้า', 'ติดเครื่องมือจัดฟัน', 'พิมพ์ปากทำรีเทนเนอร์', 'ขูดหินปูนก่อนปรับลวด'];
// Two dentists, staggered so each has a different rhythm through the day
const SLOTS: { dentist: 'dentist1' | 'dentist2'; time: string; minutes: number }[] = [
  { dentist: 'dentist1', time: '10:00', minutes: 30 },
  { dentist: 'dentist2', time: '10:30', minutes: 30 },
  { dentist: 'dentist1', time: '11:00', minutes: 45 },
  { dentist: 'dentist2', time: '13:00', minutes: 60 },
  { dentist: 'dentist1', time: '14:00', minutes: 30 },
  { dentist: 'dentist2', time: '15:30', minutes: 30 },
  { dentist: 'dentist1', time: '17:00', minutes: 30 },
];

async function seedAppointments() {
  if ((await prisma.appointment.count()) > 0) return;
  const dentists = Object.fromEntries((await prisma.user.findMany({ where: { role: 'DENTIST' } })).map((u) => [u.username, u.id]));
  const staff = await prisma.user.findUnique({ where: { username: 'staff' } });
  const patients = await prisma.patient.findMany({ orderBy: { id: 'asc' } });
  const now = new Date();
  let n = 0;

  for (let offset = -6; offset <= 6; offset++) {
    const date = bangkokDate(offset);
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0) continue; // closed on Sundays
    // Fewer bookings further out, like a real diary
    const slots = SLOTS.filter((_, i) => (offset > 3 ? i % 2 === 0 : true));
    for (const slot of slots) {
      const startAt = at(date, slot.time);
      const endAt = addMin(startAt, slot.minutes);
      const patient = patients[n % patients.length];
      const past = endAt < now;
      let status: 'PENDING' | 'CONFIRMED' | 'ARRIVED' | 'NO_SHOW' | 'CANCELLED';
      let cancelReason: string | null = null;
      // 9 is coprime with the 7 daily slots, so no-shows land on different times each day
      if (past) status = n % 9 === 4 ? 'NO_SHOW' : 'ARRIVED';
      else status = offset <= 1 || n % 3 !== 0 ? 'CONFIRMED' : 'PENDING';
      if (n % 11 === 5) {
        status = 'CANCELLED';
        cancelReason = 'คนไข้ติดธุระ ขอเลื่อนนัด';
      }
      await prisma.appointment.create({
        data: {
          patientId: patient.id,
          dentistId: dentists[slot.dentist],
          startAt,
          endAt,
          status,
          cancelReason,
          reason: REASONS[n % REASONS.length],
          createdById: staff?.id,
        },
      });
      n++;
    }
  }
  console.log(`Seeded ${n} appointments`);
}

// ─── Treatment plans, payments and visits: one patient per typical situation ───

type Method = 'CASH' | 'TRANSFER' | 'CARD';

/** Receipt numbers follow CounterService.nextReceiptNo, so later receipts from the API continue the sequence. */
async function nextReceiptNo(date: Date): Promise<string> {
  const yy = String((date.getFullYear() + 543) % 100).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const key = `RC${yy}${mm}`;
  const row = await prisma.counter.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } } });
  return `${key}-${String(row.value).padStart(5, '0')}`;
}

/** Same allocation as BillingService.createPayment: oldest debt first. */
async function pay(patientId: number, amount: Satang, date: string, method: Method, receivedById: number, note?: string) {
  const [installments, charges] = await Promise.all([
    prisma.installment.findMany({ where: { plan: { patientId, status: { not: 'CANCELLED' } } } }),
    prisma.charge.findMany({ where: { patientId } }),
  ]);
  const dues: DueItem[] = [
    ...installments.map((i) => ({ kind: 'INSTALLMENT' as const, id: i.id, dueDate: dateOnly(i.dueDate), order: i.seq, outstanding: satangOf(i.amount) - satangOf(i.paidAmount) })),
    ...charges.map((c) => ({ kind: 'CHARGE' as const, id: c.id, dueDate: dateOnly(c.chargeDate), order: c.id, outstanding: satangOf(c.amount) - satangOf(c.paidAmount) })),
  ];
  const { allocations } = allocatePayment(amount, dues);
  for (const a of allocations) {
    const data = { paidAmount: { increment: fromSatang(a.amount) } };
    if (a.kind === 'INSTALLMENT') await prisma.installment.update({ where: { id: a.id }, data });
    else await prisma.charge.update({ where: { id: a.id }, data });
  }
  const paidAt = at(date, '11:30');
  await prisma.payment.create({
    data: {
      receiptNo: await nextReceiptNo(paidAt),
      patientId,
      amount: fromSatang(amount),
      method,
      paidAt,
      note,
      receivedById,
      allocations: {
        create: allocations.map((a) => ({
          installmentId: a.kind === 'INSTALLMENT' ? a.id : null,
          chargeId: a.kind === 'CHARGE' ? a.id : null,
          amount: fromSatang(a.amount),
        })),
      },
    },
  });
}

interface PlanSeed {
  patient: number; // index into PATIENTS
  dentist: 'dentist1' | 'dentist2';
  type: 'METAL' | 'CLEAR' | 'RETAINER';
  title: string;
  total: number;
  down: number;
  count: number;
  monthsAgo: number;
  estimatedMonths: number;
  status: 'IN_TREATMENT' | 'RETAINER' | 'COMPLETED' | 'CANCELLED';
  /** How many scheduled items (down payment first) were paid on time */
  paidItems: number;
  /** Extra amount paid towards the next item — a partial payment */
  partial?: number;
  method: Method;
  /** Visit time of day, distinct per dentist so seeded visits never collide */
  time: string;
  /** Monthly visits stop this many months after the start (default: up to last month) */
  visitMonths?: number;
  procedures: (month: number, last: boolean) => string;
  notes?: (month: number) => string | undefined;
  charges?: { description: string; amount: number; monthsAfterStart: number; paid: boolean }[];
}

const metalProcedures = (m: number) =>
  m === 0 ? 'ติดเครื่องมือจัดฟัน, ขูดหินปูน' : m % 3 === 0 ? 'ปรับลวด, เปลี่ยนยางดึงฟัน' : m % 2 ? 'ปรับลวด, เปลี่ยนยางสี' : 'ปรับลวด, ตรวจความคืบหน้า';

const PLANS: PlanSeed[] = [
  {
    // On schedule, nothing owed
    patient: 0, dentist: 'dentist1', type: 'METAL', title: 'ฟันซ้อนเก บน-ล่าง', total: 45000, down: 5000, count: 18,
    monthsAgo: 8, estimatedMonths: 20, status: 'IN_TREATMENT', paidItems: 9, method: 'TRANSFER', time: '09:00',
    procedures: metalProcedures,
    notes: (m) => (m === 0 ? 'แพ้ Penicillin — หลีกเลี่ยงยากลุ่มนี้' : m === 4 ? 'ฟันหน้าเรียงตัวดีขึ้น แนะนำแปรงซอกฟันด้วยแปรงกระจุก' : undefined),
  },
  {
    // Two months overdue
    patient: 1, dentist: 'dentist2', type: 'CLEAR', title: 'Invisalign ฟันห่าง', total: 120000, down: 20000, count: 24,
    monthsAgo: 5, estimatedMonths: 18, status: 'IN_TREATMENT', paidItems: 3, method: 'CARD', time: '09:30',
    procedures: (m) => (m === 0 ? 'พิมพ์ปาก, สแกนฟัน 3 มิติ' : m === 1 ? 'เปลี่ยนชุดอุปกรณ์จัดฟันใส, ติดปุ่มยึด' : 'เปลี่ยนชุดอุปกรณ์จัดฟันใส, ตรวจความคืบหน้า'),
    notes: (m) => (m === 3 ? 'คนไข้ใส่ aligner ไม่ถึง 22 ชม./วัน ฟันยังไม่เข้าที่ ย้ำให้ใส่ตลอด' : undefined),
  },
  {
    // Braces off, wearing retainers, fully paid
    patient: 2, dentist: 'dentist1', type: 'METAL', title: 'ฟันยื่น ถอนฟันกรามน้อย 4 ซี่', total: 52000, down: 10000, count: 20,
    monthsAgo: 23, estimatedMonths: 22, status: 'RETAINER', paidItems: 21, method: 'TRANSFER', time: '12:00', visitMonths: 22,
    procedures: (m, last) => (last ? 'ถอดเครื่องมือ, ใส่รีเทนเนอร์' : m === 1 ? 'ถอนฟัน, ปรับลวด' : metalProcedures(m)),
    notes: (m) => (m === 22 ? 'ให้ใส่รีเทนเนอร์ตลอดเวลา 6 เดือนแรก จากนั้นใส่เฉพาะกลางคืน' : undefined),
    charges: [{ description: 'รีเทนเนอร์ใส บน-ล่าง', amount: 4500, monthsAfterStart: 22, paid: true }],
  },
  {
    // Just started; part of the first installment paid, extra charge unpaid
    patient: 3, dentist: 'dentist2', type: 'METAL', title: 'ฟันล่างซ้อน', total: 38000, down: 8000, count: 12,
    monthsAgo: 2, estimatedMonths: 14, status: 'IN_TREATMENT', paidItems: 1, partial: 1500, method: 'CASH', time: '16:00',
    procedures: (m) => (m === 0 ? 'ติดเครื่องมือจัดฟัน' : 'ปรับลวด, เปลี่ยนยางสี'),
    notes: (m) => (m === 0 ? 'แพ้ Aspirin และ Ibuprofen — ให้ Paracetamol แทน' : undefined),
    charges: [{ description: 'ถอนฟันน้ำนมค้าง ซี่ 75', amount: 1500, monthsAfterStart: 1, paid: false }],
  },
  {
    // Retainer-only plan, paid in full and finished
    patient: 4, dentist: 'dentist2', type: 'RETAINER', title: 'รีเทนเนอร์ใสทดแทนของเดิม', total: 6000, down: 6000, count: 0,
    monthsAgo: 14, estimatedMonths: 3, status: 'COMPLETED', paidItems: 1, method: 'CASH', time: '12:30', visitMonths: 3,
    procedures: (m) => (m === 0 ? 'พิมพ์ปาก' : m === 1 ? 'ใส่รีเทนเนอร์' : 'ตรวจความคืบหน้า'),
  },
  {
    // Badly behind: only the down payment paid, three installments and an X-ray overdue
    patient: 5, dentist: 'dentist2', type: 'CLEAR', title: 'จัดฟันใสบน-ล่าง', total: 95000, down: 15000, count: 20,
    monthsAgo: 4, estimatedMonths: 18, status: 'IN_TREATMENT', paidItems: 1, method: 'TRANSFER', time: '18:30',
    procedures: (m) => (m === 0 ? 'สแกนฟัน 3 มิติ, เอกซเรย์พาโนรามิก' : 'เปลี่ยนชุดอุปกรณ์จัดฟันใส, ตรวจความคืบหน้า'),
    notes: (m) => (m === 2 ? 'ค้างชำระ 2 งวด แจ้งคนไข้ให้ติดต่อการเงิน' : undefined),
    charges: [{ description: 'เอกซเรย์พาโนรามิก', amount: 800, monthsAfterStart: 0, paid: false }],
  },
  {
    // Starts today: the down payment is due at the front desk today
    patient: 6, dentist: 'dentist1', type: 'METAL', title: 'ฟันเกบน', total: 42000, down: 6000, count: 18,
    monthsAgo: 0, estimatedMonths: 20, status: 'IN_TREATMENT', paidItems: 0, method: 'CASH', time: '18:00',
    procedures: () => 'ติดเครื่องมือจัดฟัน',
  },
  {
    // Paid in full up front, mid-treatment
    patient: 7, dentist: 'dentist1', type: 'CLEAR', title: 'จัดฟันใส ฟันล่างซ้อนเล็กน้อย', total: 85000, down: 85000, count: 0,
    monthsAgo: 10, estimatedMonths: 14, status: 'IN_TREATMENT', paidItems: 1, method: 'CARD', time: '16:30',
    procedures: (m) => (m === 0 ? 'สแกนฟัน 3 มิติ' : 'เปลี่ยนชุดอุปกรณ์จัดฟันใส, ตรวจความคืบหน้า'),
    notes: (m) => (m === 0 ? 'หอบหืด — เตรียมยาพ่นไว้ระหว่างทำหัตถการ' : undefined),
  },
  {
    // Cancelled after a few months (moved abroad): unpaid installments are waived
    patient: 8, dentist: 'dentist1', type: 'METAL', title: 'ฟันซ้อน', total: 40000, down: 5000, count: 12,
    monthsAgo: 6, estimatedMonths: 14, status: 'CANCELLED', paidItems: 4, method: 'TRANSFER', time: '18:00', visitMonths: 3,
    procedures: (m) => (m === 0 ? 'ติดเครื่องมือจัดฟัน' : 'ปรับลวด, เปลี่ยนยางสี'),
    notes: (m) => (m === 3 ? 'ผู้ปกครองแจ้งย้ายไปต่างประเทศ ขอยกเลิกการรักษา' : undefined),
  },
];

/** Sundays are closed: move to Monday */
const openDay = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() === 0 ? addMonthsDays(date, 1) : date);
function addMonthsDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seedPlans() {
  if ((await prisma.treatmentPlan.count()) > 0) return;
  const users = Object.fromEntries((await prisma.user.findMany()).map((u) => [u.username, u.id]));
  const patients = await prisma.patient.findMany({ where: { hn: { in: PATIENTS.map((_, i) => `HN${String(i + 1).padStart(6, '0')}`) } }, orderBy: { id: 'asc' } });
  const today = bangkokDate(0);
  // Visits stay clear of the -6..+6 day window that seedAppointments fills
  const visitLimit = bangkokDate(-8);

  for (const s of PLANS) {
    const patient = patients[s.patient];
    if (!patient) continue;
    const dentistId = users[s.dentist];
    const startDate = openDay(addMonths(today, -s.monthsAgo));
    const schedule = buildSchedule({ totalPrice: s.total * 100, downPayment: s.down * 100, installmentCount: s.count, startDate });

    const plan = await prisma.treatmentPlan.create({
      data: {
        patientId: patient.id,
        dentistId,
        type: s.type,
        title: s.title,
        totalPrice: s.total,
        downPayment: s.down,
        installmentCount: s.count,
        startDate: new Date(startDate),
        estimatedMonths: s.estimatedMonths,
        installments: { create: schedule.map((i) => ({ seq: i.seq, dueDate: new Date(i.dueDate), amount: fromSatang(i.amount) })) },
      },
    });

    // Monthly visits, each with the ARRIVED appointment it was recorded against
    const lastMonth = s.visitMonths ?? s.monthsAgo;
    for (let m = 0; m <= lastMonth; m++) {
      const date = openDay(addMonths(startDate, m));
      if (date > visitLimit) break;
      const startAt = at(date, s.time);
      const appointment = await prisma.appointment.create({
        data: { patientId: patient.id, dentistId, startAt, endAt: addMin(startAt, 30), status: 'ARRIVED', reason: m === 0 ? 'เริ่มการรักษา' : 'ติดตามการรักษา', createdById: users.staff },
      });
      await prisma.visit.create({
        data: {
          patientId: patient.id,
          planId: plan.id,
          dentistId,
          appointmentId: appointment.id,
          visitDate: startAt,
          procedures: s.procedures(m, m === lastMonth && s.visitMonths !== undefined),
          notes: s.notes?.(m),
        },
      });
    }

    // Charges are created before payments so FIFO allocation sees them on their date
    for (const c of s.charges ?? []) {
      const chargeDate = openDay(addMonths(startDate, c.monthsAfterStart));
      await prisma.charge.create({
        data: { patientId: patient.id, planId: plan.id, description: c.description, amount: c.amount, chargeDate: new Date(chargeDate), createdById: users.staff },
      });
    }

    // Payments on each due date, in order (paid charges on their own date)
    const events: { date: string; amount: Satang; note?: string }[] = schedule
      .slice(0, s.paidItems)
      .filter((i) => i.dueDate <= today)
      .map((i) => ({ date: i.dueDate, amount: i.amount, note: i.seq === 0 ? 'เงินดาวน์' : undefined }));
    for (const c of s.charges ?? []) {
      if (c.paid) events.push({ date: openDay(addMonths(startDate, c.monthsAfterStart)), amount: c.amount * 100, note: c.description });
    }
    if (s.partial) events.push({ date: schedule[s.paidItems].dueDate, amount: s.partial * 100, note: 'ชำระบางส่วน' });
    events.sort((a, b) => a.date.localeCompare(b.date));
    for (const e of events) await pay(patient.id, e.amount, e.date, s.method, users.staff, e.note);

    if (s.status !== 'IN_TREATMENT') await prisma.treatmentPlan.update({ where: { id: plan.id }, data: { status: s.status } });
  }

  // Walk-in charges paid this month, so "revenue this month" on the dashboard is never empty
  const dayOfMonth = Number(today.slice(8, 10));
  const thisMonth = (daysAgo: number) => bangkokDate(-Math.min(daysAgo, dayOfMonth - 1));
  const WALK_INS: { patient: number; items: { description: string; amount: number }[]; daysAgo: number; method: Method }[] = [
    { patient: 9, items: [{ description: 'ตรวจและปรึกษาการจัดฟัน', amount: 500 }, { description: 'เอกซเรย์พาโนรามิก', amount: 800 }], daysAgo: 9, method: 'CASH' },
    { patient: 7, items: [{ description: 'ขูดหินปูน', amount: 1000 }], daysAgo: 4, method: 'TRANSFER' },
  ];
  for (const w of WALK_INS) {
    const patient = patients[w.patient];
    if (!patient) continue;
    const date = thisMonth(w.daysAgo);
    for (const it of w.items) {
      await prisma.charge.create({ data: { patientId: patient.id, description: it.description, amount: it.amount, chargeDate: new Date(date), createdById: users.staff } });
    }
    await pay(patient.id, w.items.reduce((sum, it) => sum + it.amount * 100, 0), date, w.method, users.staff, w.items.map((it) => it.description).join(', '));
  }

  // A late payer catching up on one overdue installment (still behind afterwards)
  if (patients[5]) await pay(patients[5].id, 4800_00, thisMonth(2), 'TRANSFER', users.staff, 'ชำระค่าเอกซเรย์และงวดที่ค้าง 1 งวด');

  console.log(`Seeded ${PLANS.length} treatment plans`);
}

async function main() {
  await seedUsers();
  await seedPatients();
  await seedPortalAccount();
  await seedAppointments();
  await seedPlans();
  console.log('Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
