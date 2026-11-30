/**
 * Pure rules for the audit log: which requests are recorded, and how each is described in Thai.
 * No database or framework here, so they are unit tested directly (audit.rules.spec.ts).
 */

/** Requests that change something, keyed by "METHOD /route/pattern" (without the /api prefix). */
export const AUDITED_ROUTES: Readonly<Record<string, { action: string; label: string }>> = {
  'POST /auth/login': { action: 'auth.login', label: 'เข้าสู่ระบบ' },
  'POST /auth/activate': { action: 'auth.activate', label: 'เปิดใช้งานบัญชีพอร์ทัล / ตั้งรหัสผ่านใหม่' },
  'POST /auth/change-password': { action: 'auth.password', label: 'เปลี่ยนรหัสผ่าน' },
  'POST /patients/:id/portal/code': { action: 'patient.portal_code', label: 'ออกรหัสเปิดใช้งานพอร์ทัล' },
  'POST /users': { action: 'user.create', label: 'เพิ่มผู้ใช้งาน' },
  'PATCH /users/:id': { action: 'user.update', label: 'แก้ไขผู้ใช้งาน' },
  'POST /patients': { action: 'patient.create', label: 'ลงทะเบียนคนไข้' },
  'PATCH /patients/:id': { action: 'patient.update', label: 'แก้ไขข้อมูลคนไข้' },
  'POST /appointments': { action: 'appointment.create', label: 'สร้างนัดหมาย' },
  'PATCH /appointments/:id/reschedule': { action: 'appointment.reschedule', label: 'เลื่อนนัดหมาย' },
  'PATCH /appointments/:id/status': { action: 'appointment.status', label: 'เปลี่ยนสถานะนัดหมาย' },
  'PATCH /appointments/:id/cancel': { action: 'appointment.cancel', label: 'ยกเลิกนัดหมาย' },
  'POST /treatment-plans': { action: 'plan.create', label: 'สร้างแผนการรักษา' },
  'PATCH /treatment-plans/:id': { action: 'plan.update', label: 'แก้ไขแผนการรักษา' },
  'PATCH /treatment-plans/:id/status': { action: 'plan.status', label: 'เปลี่ยนสถานะแผนการรักษา' },
  'POST /visits': { action: 'visit.create', label: 'บันทึกการรักษา' },
  'PATCH /visits/:id': { action: 'visit.update', label: 'แก้ไขบันทึกการรักษา' },
  'POST /visits/:id/attachments': { action: 'attachment.upload', label: 'อัปโหลดภาพ / ไฟล์แนบ' },
  'DELETE /attachments/:id': { action: 'attachment.delete', label: 'ลบไฟล์แนบ' },
  'POST /charges': { action: 'charge.create', label: 'เพิ่มค่าใช้จ่าย' },
  'POST /charges/:id/void': { action: 'charge.void', label: 'ยกเลิกค่าใช้จ่าย' },
  'POST /payments': { action: 'payment.create', label: 'รับชำระเงิน' },
  'POST /payments/:id/void': { action: 'payment.void', label: 'ยกเลิกใบเสร็จ' },
  'POST /notifications/reminders/run': { action: 'reminder.send', label: 'ส่งแจ้งเตือนนัด' },
};

/** Failed sign-ins and activations are recorded too (wrong password or code, locked out). */
export const FAILED_LOGIN = { action: 'auth.login_failed', label: 'เข้าสู่ระบบไม่สำเร็จ' };
export const FAILED_ACTIVATION = { action: 'auth.activate_failed', label: 'เปิดใช้งานบัญชีพอร์ทัลไม่สำเร็จ' };

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'รอยืนยัน',
  CONFIRMED: 'ยืนยันแล้ว',
  ARRIVED: 'มาตามนัด',
  NO_SHOW: 'ไม่มาตามนัด',
  CANCELLED: 'ยกเลิก',
  IN_TREATMENT: 'กำลังรักษา',
  RETAINER: 'ใส่รีเทนเนอร์',
  COMPLETED: 'เสร็จสิ้น',
};

/** "/api/payments/:id/void" → "POST /payments/:id/void" */
export function routeKey(method: string, routePath: string): string {
  return `${method.toUpperCase()} ${routePath.replace(/^\/api(?=\/)/, '')}`;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

const baht = (n: number) => `${n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท`;
const when = (iso: string) =>
  new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** "ชื่อ นามสกุล" of a patient-like object */
function personName(o: Obj | undefined): string | undefined {
  const first = str(o?.firstName);
  return first ? [first, str(o?.lastName)].filter(Boolean).join(' ') : undefined;
}

/**
 * A short Thai summary of what was done, from the request body and the response — e.g.
 * "RC6911-00004 · คุณธนกร ศรีสวัสดิ์ · 500.00 บาท · เหตุผล: บันทึกยอดผิด". Never includes passwords.
 */
export function describe(body: unknown, response: unknown): string | null {
  // An upload answers with the list of stored files
  if (Array.isArray(response)) {
    const names = response.map((f) => str(obj(f)?.fileName)).filter(Boolean);
    return names.length ? `${names.length} ไฟล์: ${names.join(', ')}`.slice(0, 500) : null;
  }
  const b = obj(body) ?? {};
  const r = obj(response) ?? {};
  const patient = obj(r.patient) ?? (str(r.hn) ? r : undefined);
  const parts = [
    str(r.receiptNo),
    str(patient?.hn),
    personName(patient) && `คุณ${personName(patient)}`,
    str(r.username) ?? str(b.username),
    str(r.description) ?? str(b.description),
    str(r.title),
    str(r.startAt) && `นัด ${when(r.startAt as string)}`,
    num(r.total) !== undefined ? baht(r.total as number) : num(b.amount) !== undefined ? baht(b.amount as number) : undefined,
    str(b.status) && `สถานะ → ${STATUS_LABEL[b.status as string] ?? b.status}`,
    str(b.reason) && `เหตุผล: ${b.reason as string}`,
    num(r.sent) !== undefined && `ส่ง ${r.sent as number} ข้อความ`,
    str(r.fileName),
  ].filter((p): p is string => !!p);
  const text = [...new Set(parts)].join(' · ');
  return text ? text.slice(0, 500) : null;
}

/** The record's id: the :id in the URL, or the id of what was created. */
export function entityIdOf(params: Obj | undefined, response: unknown): number | null {
  const fromParam = Number(params?.id);
  if (Number.isInteger(fromParam) && fromParam > 0) return fromParam;
  const id = obj(response)?.id;
  return typeof id === 'number' ? id : null;
}
