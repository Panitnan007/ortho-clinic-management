import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

/**
 * The API as clients see it — status codes, bodies, cookies — on the seeded e2e database.
 * Each test cleans up what it creates, so the suite can run again and again on the same database.
 */
describe('OrthoCare API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const bearer: Record<string, string> = {};

  /** A signed-in user without going through the sign-in route (fast, and no lockout bookkeeping) */
  const tokenFor = async (username: string) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { username } });
    return `Bearer ${(await app.get(TokenService).issue(String(user.id))).accessToken}`;
  };

  /** A weekday far in the future, so these bookings never meet the seeded calendar */
  const futureDay = (weekday: number) => {
    const d = new Date(Date.now() + 400 * 86_400_000);
    while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  };
  const at = (day: string, hm: string) => `${day}T${hm}:00+07:00`;

  beforeAll(async () => {
    const { AppModule } = await import('../src/app.module.js'); // after the env: module options read it on import
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.init();
    prisma = app.get(PrismaService);
    // Leftovers of an interrupted earlier run
    await prisma.appointment.deleteMany({ where: { reason: 'e2e' } });
    for (const u of ['admin', 'staff', 'dentist1', 'dentist2', 'patient1']) bearer[u] = await tokenFor(u);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('sign-in', () => {
    it('answers a wrong password with 401 in Thai', async () => {
      const res = await http().post('/api/auth/login').send({ username: 'staff', password: 'wrong-password' }).expect(401);
      expect(res.body.message).toBe('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    });

    it('sets an httpOnly SameSite=Strict session cookie that authenticates later requests', async () => {
      const res = await http().post('/api/auth/login').send({ username: 'staff', password: 'password123' }).expect(200);
      const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('ortho_session='));
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      const me = await http().get('/api/auth/me').set('cookie', cookie!.split(';')[0]).expect(200);
      expect(me.body).toMatchObject({ username: 'staff', role: 'STAFF' });
    });

    it('locks an account for this IP after 5 wrong passwords (429)', async () => {
      const username = `nobody-${Date.now()}`; // a throwaway name: never locks a real account
      for (let i = 0; i < 5; i++) await http().post('/api/auth/login').send({ username, password: 'x' }).expect(401);
      const res = await http().post('/api/auth/login').send({ username, password: 'x' }).expect(429);
      expect(res.body.message).toContain('กรุณารอ');
    });
  });

  describe('roles', () => {
    it('401 without a session, 403 outside the role', async () => {
      await http().get('/api/patients').expect(401);
      await http().get('/api/users').set('authorization', bearer.staff).expect(403);
      await http().post('/api/payments/1/void').set('authorization', bearer.staff).send({ reason: 'x' }).expect(403);
    });

    it('a patient account sees its own portal and nothing else', async () => {
      const portal = await http().get('/api/portal/me').set('authorization', bearer.patient1).expect(200);
      expect(portal.body.patient.hn).toBe('HN000002');
      for (const path of ['/api/patients', '/api/billing/patients/2', '/api/appointments?patientId=2', '/api/dashboard']) {
        await http().get(path).set('authorization', bearer.patient1).expect(403);
      }
      await http().get('/api/portal/me').set('authorization', bearer.staff).expect(403);
    });
  });

  describe('appointments', () => {
    const dentistId = async () => (await prisma.user.findUniqueOrThrow({ where: { username: 'dentist2' } })).id;

    it('rejects a second booking that overlaps the same dentist (409), then frees the slot on cancel', async () => {
      const day = futureDay(2); // Tuesday
      const body = { patientId: 1, dentistId: await dentistId(), startAt: at(day, '19:00'), endAt: at(day, '19:30'), reason: 'e2e' };
      const first = await http().post('/api/appointments').set('authorization', bearer.staff).send(body).expect(201);
      const clash = await http().post('/api/appointments').set('authorization', bearer.staff).send({ ...body, patientId: 3, startAt: at(day, '19:15'), endAt: at(day, '19:45') }).expect(409);
      expect(clash.body.message).toContain('มีนัด');
      await http().patch(`/api/appointments/${first.body.id}/cancel`).set('authorization', bearer.staff).send({ reason: 'e2e' }).expect(200);
      const again = await http().post('/api/appointments').set('authorization', bearer.staff).send(body).expect(201);
      await prisma.appointment.deleteMany({ where: { id: { in: [first.body.id, again.body.id] } } });
    });

    it.each([
      ['on a Sunday', 0, '10:00', '10:30', 'วันอาทิตย์'],
      ['before opening', 3, '07:00', '07:30', 'เวลาทำการ'],
      ['past closing', 3, '19:45', '20:15', 'เวลาทำการ'],
    ])('refuses a booking %s (400)', async (_, weekday, from, to, message) => {
      const day = futureDay(weekday);
      const res = await http()
        .post('/api/appointments')
        .set('authorization', bearer.staff)
        .send({ patientId: 1, dentistId: await dentistId(), startAt: at(day, from), endAt: at(day, to), reason: 'e2e' })
        .expect(400);
      expect(res.body.message).toContain(message);
    });
  });

  describe('billing', () => {
    const outstanding = async (patientId: number) =>
      (await http().get(`/api/billing/patients/${patientId}`).set('authorization', bearer.staff).expect(200)).body.summary.outstanding as number;

    it('takes a payment and voids it: the receipt stays, the amount is owed again, the audit log records both', async () => {
      const before = await outstanding(2);
      const paid = await http().post('/api/payments').set('authorization', bearer.staff).send({ patientId: 2, amount: 100, method: 'CASH' }).expect(201);
      expect(paid.body.receiptNo).toMatch(/^RC\d{4}-\d{5}$/);
      expect(await outstanding(2)).toBeCloseTo(before - 100, 2);

      const voided = await http().post(`/api/payments/${paid.body.id}/void`).set('authorization', bearer.admin).send({ reason: 'e2e: บันทึกผิด' }).expect(200);
      expect(voided.body.voided.reason).toBe('e2e: บันทึกผิด');
      expect(await outstanding(2)).toBeCloseTo(before, 2);
      await http().post(`/api/payments/${paid.body.id}/void`).set('authorization', bearer.admin).send({ reason: 'again' }).expect(400);

      await new Promise((r) => setTimeout(r, 200)); // the audit log is written after the response
      const log = await http().get(`/api/audit-logs?q=${paid.body.receiptNo}`).set('authorization', bearer.admin).expect(200);
      expect(log.body.items.map((e: { action: string }) => e.action)).toEqual(expect.arrayContaining(['payment.create', 'payment.void']));
    });

    it('refuses to take more than is owed (400)', async () => {
      const res = await http().post('/api/payments').set('authorization', bearer.staff).send({ patientId: 2, amount: 9_999_999, method: 'CASH' }).expect(400);
      expect(res.body.message).toContain('เกินยอดค้างชำระ');
    });
  });

  describe('patients', () => {
    it('warns about a likely duplicate (same phone) with 409 and the matches', async () => {
      const res = await http()
        .post('/api/patients')
        .set('authorization', bearer.staff)
        .send({ firstName: 'ทดสอบ', lastName: 'ซ้ำ', birthDate: '2001-01-01', phone: '081-234-5678' })
        .expect(409);
      expect(res.body.errorCode).toBe('DUPLICATE_PATIENT');
      expect(res.body.duplicates[0].hn).toBe('HN000001');
    });
  });

  describe('portal activation (code from the front desk)', () => {
    // HN000004 has no portal account in the seed; the test removes the one it makes
    const removeAccount = async () => {
      const p = await prisma.patient.findUniqueOrThrow({ where: { hn: 'HN000004' } });
      await prisma.user.deleteMany({ where: { patientId: p.id } });
      return p.id;
    };
    afterAll(removeAccount);

    it('staff issue a code; the patient activates with HN + code, signs in, and the code cannot be reused', async () => {
      const id = await removeAccount();
      await http().post(`/api/patients/${id}/portal/code`).set('authorization', bearer.dentist1).send({}).expect(403);
      const issued = await http().post(`/api/patients/${id}/portal/code`).set('authorization', bearer.staff).send({ sendSms: true }).expect(201);
      expect(issued.body.code).toMatch(/^\d{6}$/);
      expect(issued.body.smsTo).toMatch(/^\d{3}-xxx-\d{4}$/);

      const wrong = issued.body.code === '000000' ? '111111' : '000000';
      const bad = await http().post('/api/auth/activate/check').send({ hn: 'HN000004', code: wrong }).expect(400);
      expect(bad.body.message).toContain('ไม่ถูกต้อง');
      const ok = await http().post('/api/auth/activate/check').send({ hn: 'hn000004', code: issued.body.code }).expect(200);
      expect(ok.body.existingUsername).toBeNull();

      const username = `p4e2e${Date.now() % 100000}`;
      const act = await http().post('/api/auth/activate').send({ hn: 'HN000004', code: issued.body.code, username, password: 'portal-pass-1' }).expect(200);
      expect(act.body.user).toMatchObject({ username, role: 'PATIENT' });
      expect(([] as string[]).concat(act.headers['set-cookie'] ?? []).some((c) => c.startsWith('ortho_session='))).toBe(true);

      await http().post('/api/auth/activate').send({ hn: 'HN000004', code: issued.body.code, username: 'other', password: 'portal-pass-2' }).expect(400);
      const login = await http().post('/api/auth/login').send({ username, password: 'portal-pass-1' }).expect(200);
      const me = await http().get('/api/portal/me').set('authorization', `Bearer ${login.body.accessToken}`).expect(200);
      expect(me.body.patient.hn).toBe('HN000004');

      // A new code for an existing account resets its password and keeps the username
      const again = await http().post(`/api/patients/${id}/portal/code`).set('authorization', bearer.staff).send({}).expect(201);
      expect(again.body.hasAccount).toBe(true);
      const check2 = await http().post('/api/auth/activate/check').send({ hn: 'HN000004', code: again.body.code }).expect(200);
      expect(check2.body.existingUsername).toBe(username);
      await http().post('/api/auth/activate').send({ hn: 'HN000004', code: again.body.code, password: 'portal-pass-3' }).expect(200);
      await http().post('/api/auth/login').send({ username, password: 'portal-pass-3' }).expect(200);
    });

    it('cancels a code after 5 wrong tries', async () => {
      const id = await removeAccount();
      const issued = await http().post(`/api/patients/${id}/portal/code`).set('authorization', bearer.staff).send({}).expect(201);
      const wrong = issued.body.code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) await http().post('/api/auth/activate/check').send({ hn: 'HN000004', code: wrong }).expect(400);
      await http().post('/api/auth/activate/check').send({ hn: 'HN000004', code: issued.body.code }).expect(400);
    });

    it('a signed-in user changes their own password', async () => {
      const token = bearer.dentist2;
      await http().post('/api/auth/change-password').set('authorization', token).send({ currentPassword: 'wrong', newPassword: 'whatever-123' }).expect(401);
      await http().post('/api/auth/change-password').set('authorization', token).send({ currentPassword: 'password123', newPassword: 'temporary-456' }).expect(204);
      await http().post('/api/auth/change-password').set('authorization', token).send({ currentPassword: 'temporary-456', newPassword: 'password123' }).expect(204);
    });
  });

  describe('attachments', () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

    it('stores a real image on the dentist’s own record, serves it back, rejects a disguised file', async () => {
      const dentist = await prisma.user.findUniqueOrThrow({ where: { username: 'dentist1' } });
      const visit = await prisma.visit.findFirstOrThrow({ where: { dentistId: dentist.id }, orderBy: { id: 'desc' } });

      const up = await http().post(`/api/visits/${visit.id}/attachments`).set('authorization', bearer.dentist1).attach('files', png, 'ฟิล์ม.png').expect(201);
      expect(up.body[0]).toMatchObject({ fileName: 'ฟิล์ม.png', mimeType: 'image/png' });

      const file = await http().get(`/api/attachments/${up.body[0].id}`).set('authorization', bearer.staff).expect(200);
      expect(file.headers['content-type']).toBe('image/png');

      await http().post(`/api/visits/${visit.id}/attachments`).set('authorization', bearer.dentist1).attach('files', Buffer.from('<html></html>'), 'photo.jpg').expect(400);
      await http().post(`/api/visits/${visit.id}/attachments`).set('authorization', bearer.dentist2).attach('files', png, 'x.png').expect(403);

      await http().delete(`/api/attachments/${up.body[0].id}`).set('authorization', bearer.dentist1).expect(200);
    });
  });
});
