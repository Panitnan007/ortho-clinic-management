import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaClient } from '../src/generated/prisma/client.js';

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

async function main() {
  await seedUsers();
  await seedPatients();
  await seedAppointments();
  console.log('Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
