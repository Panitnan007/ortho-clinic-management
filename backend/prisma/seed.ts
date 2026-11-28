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

async function main() {
  await seedUsers();
  await seedPatients();
  console.log('Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
