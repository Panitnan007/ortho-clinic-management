/**
 * Installment schedule maths — pure functions, no database, unit tested in installments.spec.ts.
 *
 * Money is handled as integer satang (1 baht = 100 satang) so no floating-point error can creep in.
 * Dates are calendar dates ("YYYY-MM-DD") with no time or timezone, so a due date never shifts by a day.
 */

export type Satang = number;

/** "12,345.67" | "12345.67" | 12345.67 → 1234567. Rejects more than two decimal places. */
export function toSatang(value: string | number): Satang {
  const text = String(value).replace(/,/g, '').trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error(`Invalid money amount: ${value}`);
  const [, minus, baht, frac = ''] = match;
  const satang = Number(baht) * 100 + Number(frac.padEnd(2, '0'));
  return minus ? -satang : satang;
}

/** 1234567 → "12345.67" (the format Prisma Decimal columns accept) */
export function fromSatang(satang: Satang): string {
  const sign = satang < 0 ? '-' : '';
  const abs = Math.abs(satang);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

// ─── Calendar dates ───

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(date: string): { y: number; m: number; d: number } {
  const match = DATE_RE.exec(date);
  if (!match) throw new Error(`Invalid date: ${date}`);
  const [y, m, d] = match.slice(1).map(Number);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) throw new Error(`Invalid date: ${date}`);
  return { y, m, d };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Same day `months` later, clamped to the end of shorter months:
 * 2026-01-31 + 1 → 2026-02-28, + 2 → 2026-03-31 (always counted from the original date, so it never drifts).
 */
export function addMonths(date: string, months: number): string {
  const { y, m, d } = parseDate(date);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`;
}

// ─── Schedule ───

export interface ScheduleInput {
  totalPrice: Satang;
  downPayment: Satang;
  installmentCount: number;
  /** Treatment start date, YYYY-MM-DD. The down payment is due that day. */
  startDate: string;
}

export interface ScheduledInstallment {
  /** 0 = down payment, 1..N = monthly installments */
  seq: number;
  dueDate: string;
  amount: Satang;
}

export const MAX_INSTALLMENTS = 60;

export class ScheduleError extends Error {}

/**
 * Splits (total − down payment) into `installmentCount` monthly payments.
 *
 * Each installment is rounded down to whole baht — clinics quote round figures — and the final installment
 * absorbs the remainder, so the schedule always adds up to the total price exactly.
 * e.g. 50,000 over 7 → 7,142 × 6 + 7,148.
 */
export function buildSchedule({ totalPrice, downPayment, installmentCount, startDate }: ScheduleInput): ScheduledInstallment[] {
  parseDate(startDate);
  if (!Number.isInteger(totalPrice) || !Number.isInteger(downPayment)) throw new ScheduleError('จำนวนเงินไม่ถูกต้อง');
  if (totalPrice <= 0) throw new ScheduleError('ราคารวมต้องมากกว่า 0');
  if (downPayment < 0) throw new ScheduleError('เงินดาวน์ต้องไม่ติดลบ');
  if (downPayment > totalPrice) throw new ScheduleError('เงินดาวน์ต้องไม่เกินราคารวม');
  if (!Number.isInteger(installmentCount) || installmentCount < 0 || installmentCount > MAX_INSTALLMENTS) {
    throw new ScheduleError(`จำนวนงวดต้องอยู่ระหว่าง 0–${MAX_INSTALLMENTS}`);
  }

  const financed = totalPrice - downPayment;
  if (installmentCount === 0 && financed > 0) {
    throw new ScheduleError('ไม่ผ่อนชำระ (0 งวด) ต้องชำระเต็มจำนวนเป็นเงินดาวน์');
  }

  const schedule: ScheduledInstallment[] = [];
  if (downPayment > 0) schedule.push({ seq: 0, dueDate: startDate, amount: downPayment });
  if (installmentCount === 0) return schedule;

  const perInstallment = Math.floor(financed / installmentCount / 100) * 100; // whole baht
  if (perInstallment <= 0) throw new ScheduleError('ยอดผ่อนต่องวดน้อยเกินไป กรุณาลดจำนวนงวด');
  const last = financed - perInstallment * (installmentCount - 1);

  for (let seq = 1; seq <= installmentCount; seq++) {
    schedule.push({
      seq,
      dueDate: addMonths(startDate, seq),
      amount: seq === installmentCount ? last : perInstallment,
    });
  }
  return schedule;
}

/** Preview for the plan form: what each month costs, before anything is saved. */
export function summarizeSchedule(input: ScheduleInput) {
  const schedule = buildSchedule(input);
  const monthly = schedule.filter((s) => s.seq > 0);
  return {
    downPayment: input.downPayment,
    financed: input.totalPrice - input.downPayment,
    perInstallment: monthly[0]?.amount ?? 0,
    lastInstallment: monthly.at(-1)?.amount ?? 0,
    firstDueDate: monthly[0]?.dueDate ?? null,
    lastDueDate: monthly.at(-1)?.dueDate ?? null,
    schedule,
  };
}
