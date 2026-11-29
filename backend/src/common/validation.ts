import { BadRequestException, ValidationPipe, type ValidationError } from '@nestjs/common';

/**
 * Thai validation messages for every endpoint.
 *
 * class-validator's defaults are English ("amount must be a number ..."). Instead of repeating a Thai
 * `message` on every decorator, the pipe translates by constraint name and field label. A decorator that
 * already carries a Thai message (e.g. the username rule) keeps it.
 */

/** Field name → how staff call it */
export const FIELD_LABELS: Record<string, string> = {
  username: 'ชื่อผู้ใช้',
  password: 'รหัสผ่าน',
  fullName: 'ชื่อ-นามสกุล',
  role: 'บทบาท',
  isActive: 'สถานะการใช้งาน',
  firstName: 'ชื่อ',
  lastName: 'นามสกุล',
  nickname: 'ชื่อเล่น',
  birthDate: 'วันเกิด',
  gender: 'เพศ',
  phone: 'เบอร์โทร',
  email: 'อีเมล',
  address: 'ที่อยู่',
  drugAllergies: 'ประวัติแพ้ยา',
  medicalNotes: 'โรคประจำตัว',
  patientId: 'คนไข้',
  dentistId: 'ทันตแพทย์',
  appointmentId: 'นัดหมาย',
  excludeId: 'นัดหมายที่ยกเว้น',
  planId: 'แผนการรักษา',
  startAt: 'เวลาเริ่ม',
  endAt: 'เวลาสิ้นสุด',
  reason: 'เหตุผล',
  note: 'หมายเหตุ',
  notes: 'หมายเหตุ',
  status: 'สถานะ',
  type: 'ประเภทการรักษา',
  title: 'ชื่อแผน',
  totalPrice: 'ราคารวม',
  downPayment: 'เงินดาวน์',
  installmentCount: 'จำนวนงวด',
  startDate: 'วันเริ่มรักษา',
  estimatedMonths: 'ระยะเวลาการรักษา',
  description: 'รายการ',
  amount: 'จำนวนเงิน',
  chargeDate: 'วันที่',
  method: 'ช่องทางชำระ',
  visitDate: 'วันที่รักษา',
  procedures: 'หัตถการ',
  nextAppointment: 'นัดครั้งถัดไป',
  charges: 'ค่าใช้จ่าย',
  from: 'วันที่เริ่มต้น',
  to: 'วันที่สิ้นสุด',
  q: 'คำค้นหา',
  page: 'หน้า',
  pageSize: 'จำนวนต่อหน้า',
};

const THAI = /[฀-๿]/;

/** One Thai sentence for a failed constraint. `args` are the decorator's arguments (min, max, ...). */
function translate(constraint: string, label: string, original: string, args: unknown[]): string {
  if (THAI.test(original)) return original; // already written in Thai at the decorator
  // 1000000 → 1,000,000 so limits read like money
  const n = typeof args[0] === 'string' && Math.abs(Number(args[0])) >= 1000 ? Number(args[0]).toLocaleString('en-US') : args[0];
  switch (constraint) {
    case 'isNotEmpty':
      return `กรุณากรอก${label}`;
    case 'isDefined':
      return `กรุณาระบุ${label}`;
    case 'isString':
      return `${label}ต้องเป็นข้อความ`;
    case 'isInt':
      return `${label}ต้องเป็นจำนวนเต็ม`;
    case 'isNumber':
      return `${label}ต้องเป็นตัวเลข (ทศนิยมไม่เกิน 2 ตำแหน่ง)`;
    case 'isBoolean':
      return `${label}ต้องเป็นจริงหรือเท็จ`;
    case 'isDateString':
    case 'isISO8601':
      return `${label}ต้องเป็นวันที่/เวลาที่ถูกต้อง`;
    case 'matches':
      return `รูปแบบ${label}ไม่ถูกต้อง`;
    case 'isEmail':
      return `${label}ไม่ถูกต้อง`;
    case 'isEnum':
    case 'isIn':
      return `${label}ไม่ถูกต้อง`;
    case 'min':
      return `${label}ต้องไม่น้อยกว่า ${n}`;
    case 'max':
      return `${label}ต้องไม่เกิน ${n}`;
    case 'minLength':
      return `${label}ต้องมีอย่างน้อย ${n} ตัวอักษร`;
    case 'maxLength':
      return `${label}ยาวได้ไม่เกิน ${n} ตัวอักษร`;
    case 'isArray':
      return `${label}ต้องเป็นรายการ`;
    case 'arrayMaxSize':
      return `${label}มีได้ไม่เกิน ${n} รายการ`;
    case 'arrayMinSize':
      return `${label}ต้องมีอย่างน้อย ${n} รายการ`;
    case 'whitelistValidation':
      return `ไม่รู้จักข้อมูล "${label}"`;
    case 'nestedValidation':
      return `${label}ไม่ถูกต้อง`;
    default:
      return `${label}ไม่ถูกต้อง`;
  }
}

const PRIORITY = ['whitelistValidation', 'isDefined', 'isNotEmpty', 'isString', 'isInt', 'isNumber', 'isBoolean', 'isDateString', 'isISO8601', 'isEnum', 'isIn', 'isArray', 'matches', 'isEmail']
const rank = (c: string) => {
  const i = PRIORITY.indexOf(c)
  return i === -1 ? PRIORITY.length : i
}

/** Flattens nested errors (charges[0].amount, nextAppointment.startAt) into Thai messages. */
export function thaiMessages(errors: ValidationError[], parent?: string): string[] {
  const out: string[] = [];
  for (const e of errors) {
    const isIndex = /^\d+$/.test(e.property);
    const label = isIndex
      ? `${parent ?? ''} รายการที่ ${Number(e.property) + 1}`.trim()
      : `${FIELD_LABELS[e.property] ?? e.property}${parent ? ` (${parent})` : ''}`;
    // One message per field: the most basic problem first ("missing" before "wrong type" before "too long")
    const failed = Object.entries(e.constraints ?? {}).sort(([a], [b]) => rank(a) - rank(b))[0];
    if (failed) {
      const [constraint, original] = failed;
      // class-validator doesn't expose the numbers separately; read them back from the English text
      const nums = original.match(/-?\d+(\.\d+)?/g) ?? [];
      out.push(translate(constraint, label, original, nums));
    }
    if (e.children?.length) out.push(...thaiMessages(e.children, isIndex ? label : (FIELD_LABELS[e.property] ?? e.property)));
  }
  return [...new Set(out)];
}

export const thaiValidationPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new BadRequestException(thaiMessages(errors)),
  });
