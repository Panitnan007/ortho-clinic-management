import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ACTIVATION_TTL_MS, MAX_ACTIVATION_ATTEMPTS, codeMatches, generateCode, hashCode, maskPhone, unusableReason } from './activation.rules.js';

/** One answer for every failure, so the form doesn't reveal which HNs exist or have codes */
const INVALID = 'HN หรือรหัสเปิดใช้งานไม่ถูกต้อง หรือรหัสหมดอายุแล้ว กรุณาติดต่อคลินิกเพื่อขอรหัสใหม่';
const USERNAME = /^[a-z0-9._-]{3,30}$/;

/**
 * Self-service portal accounts without self-registration: the front desk checks who the patient is,
 * issues a one-time code, and the patient uses HN + code to choose a username and password.
 * The same code flow resets a forgotten password.
 */
@Injectable()
export class ActivationService {
  private readonly logger = new Logger('Portal');

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** For the patient page: does this patient have a portal account, and is a code waiting? */
  async status(patientId: number) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, select: { id: true } });
    if (!patient) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
    const [account, pending] = await Promise.all([
      this.prisma.user.findUnique({ where: { patientId }, select: { username: true, isActive: true, createdAt: true } }),
      this.prisma.portalActivation.findFirst({
        where: { patientId, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: MAX_ACTIVATION_ATTEMPTS } },
        orderBy: { id: 'desc' },
        select: { expiresAt: true, createdAt: true },
      }),
    ]);
    return { account, pendingCode: pending && { expiresAt: pending.expiresAt, issuedAt: pending.createdAt } };
  }

  /**
   * Issues a new code (any earlier unused one stops working). The code is returned once, to show or
   * print at the desk; with `sendSms` it is also "sent" to the patient's phone (simulated: written to the log).
   */
  async issue(patientId: number, sendSms: boolean, staff: AuthUser) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, select: { id: true, hn: true, firstName: true, lastName: true, phone: true } });
    if (!patient) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
    const code = generateCode();
    const expiresAt = new Date(Date.now() + ACTIVATION_TTL_MS);
    await this.prisma.$transaction([
      this.prisma.portalActivation.updateMany({ where: { patientId, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.prisma.portalActivation.create({ data: { patientId, codeHash: hashCode(patientId, code), expiresAt, createdById: staff.id } }),
    ]);
    const hasAccount = (await this.prisma.user.count({ where: { patientId } })) > 0;
    let smsTo: string | null = null;
    if (sendSms) {
      smsTo = maskPhone(patient.phone);
      // Simulated delivery, like the appointment reminders: logged instead of sent
      this.logger.log(`[SMS จำลอง] ถึง ${smsTo}: รหัส${hasAccount ? 'ตั้งรหัสผ่านใหม่' : 'เปิดใช้งาน'}พอร์ทัล OrthoCare ของคุณคือ ${code} (HN ${patient.hn}) ใช้ได้ถึง ${expiresAt.toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' })}`);
    }
    const { phone: _phone, ...who } = patient;
    return { code, expiresAt, hasAccount, smsTo, patient: who };
  }

  /** Step 1 of the activation form: is this HN + code good? Wrong codes count toward the limit. */
  async check(hn: string, code: string) {
    const { patient } = await this.verify(hn, code);
    const account = await this.prisma.user.findUnique({ where: { patientId: patient.id }, select: { username: true } });
    return { firstName: patient.firstName, existingUsername: account?.username ?? null };
  }

  /**
   * Step 2: create the portal account (or, if one exists, set its new password), spend the code,
   * and return the user to sign in as.
   */
  async activate(hn: string, code: string, username: string | undefined, password: string): Promise<AuthUser> {
    const { patient, activation } = await this.verify(hn, code);
    const passwordHash = await this.passwordHasher.hash(password);
    const existing = await this.prisma.user.findUnique({ where: { patientId: patient.id } });

    let user;
    if (existing) {
      user = await this.prisma.user.update({ where: { id: existing.id }, data: { passwordHash, isActive: true } });
    } else {
      const name = username?.trim().toLowerCase() ?? '';
      if (!USERNAME.test(name)) throw new BadRequestException('ชื่อผู้ใช้ต้องเป็น a–z, 0–9, . _ - ความยาว 3–30 ตัวอักษร');
      if (await this.prisma.user.count({ where: { username: name } })) throw new ConflictException('ชื่อผู้ใช้นี้มีคนใช้แล้ว กรุณาเลือกชื่ออื่น');
      user = await this.prisma.user.create({
        data: { username: name, fullName: `${patient.firstName} ${patient.lastName}`, role: Role.PATIENT, patientId: patient.id, passwordHash },
      });
    }
    // Spend the code only if nobody spent it in the meantime
    const spent = await this.prisma.portalActivation.updateMany({ where: { id: activation.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!spent.count) throw new BadRequestException(INVALID);
    return { id: user.id, username: user.username, fullName: user.fullName, role: user.role, patientId: user.patientId };
  }

  /** Any signed-in user changes their own password. */
  async changePassword(user: AuthUser, currentPassword: string, newPassword: string) {
    const found = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await this.passwordHasher.verify(currentPassword, found.passwordHash))) throw new UnauthorizedException('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    if (currentPassword === newPassword) throw new BadRequestException('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม');
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await this.passwordHasher.hash(newPassword) } });
  }

  /** The patient by HN and their current code, counting a wrong code against it. */
  private async verify(hn: string, code: string) {
    const patient = await this.prisma.patient.findUnique({ where: { hn: hn.trim().toUpperCase() }, select: { id: true, firstName: true, lastName: true } });
    const activation = patient && (await this.prisma.portalActivation.findFirst({ where: { patientId: patient.id }, orderBy: { id: 'desc' } }));
    if (!patient || !activation || unusableReason(activation)) throw new BadRequestException(INVALID);
    if (!codeMatches(patient.id, code.trim(), activation.codeHash)) {
      await this.prisma.portalActivation.update({ where: { id: activation.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException(INVALID);
    }
    return { patient, activation };
  }
}
