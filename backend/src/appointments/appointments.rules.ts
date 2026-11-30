/**
 * Pure appointment business rules — no database, no framework — so they can be unit tested directly.
 */
import { AppointmentStatus } from '../generated/prisma/enums.js';

/** Statuses that occupy the dentist's time. Cancelled and no-show appointments free the slot. */
export const BLOCKING_STATUSES: readonly AppointmentStatus[] = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.ARRIVED,
];

export const MIN_DURATION_MINUTES = 10;
export const MAX_DURATION_MINUTES = 240;

export interface TimeRange {
  startAt: Date;
  endAt: Date;
}

/**
 * Half-open ranges [start, end): an appointment ending at 10:00 does NOT overlap one starting at 10:00,
 * so back-to-back bookings are allowed. Must match the `tstzrange(..., '[)')` used by the DB constraint.
 */
export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return a.startAt.getTime() < b.endAt.getTime() && b.startAt.getTime() < a.endAt.getTime();
}

export interface ExistingAppointment extends TimeRange {
  id: number;
  status: AppointmentStatus;
}

/**
 * Appointments that would clash with `candidate`.
 * `excludeId` skips the appointment being rescheduled, so moving it by 15 minutes doesn't clash with itself.
 */
export function findConflicts<T extends ExistingAppointment>(
  candidate: TimeRange,
  existing: readonly T[],
  excludeId?: number,
): T[] {
  return existing.filter(
    (a) => a.id !== excludeId && BLOCKING_STATUSES.includes(a.status) && rangesOverlap(candidate, a),
  );
}

/** Returns an error message, or null when the time range is acceptable. */
export function validateTimeRange({ startAt, endAt }: TimeRange, now = new Date()): string | null {
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) return 'วันเวลาไม่ถูกต้อง';
  if (endAt <= startAt) return 'เวลาสิ้นสุดต้องหลังเวลาเริ่ม';
  const minutes = (endAt.getTime() - startAt.getTime()) / 60_000;
  if (minutes < MIN_DURATION_MINUTES) return `นัดหมายต้องมีระยะเวลาอย่างน้อย ${MIN_DURATION_MINUTES} นาที`;
  if (minutes > MAX_DURATION_MINUTES) return `นัดหมายต้องไม่เกิน ${MAX_DURATION_MINUTES / 60} ชั่วโมง`;
  if (startAt < now) return 'ไม่สามารถนัดหมายย้อนหลังได้';
  return validateClinicHours({ startAt, endAt });
}

/**
 * Clinic opening hours, Bangkok time (UTC+7, no daylight saving): Monday–Saturday 08:00–20:00.
 * The frontend offers only these times, but the rule lives here so a direct API call can't book outside them.
 */
export const CLINIC_HOURS = { open: 8 * 60, close: 20 * 60, closedWeekday: 0 /* Sunday */ } as const;
const BANGKOK_OFFSET_MS = 7 * 60 * 60_000;

/** Weekday (0 = Sunday) and minutes since midnight, in Bangkok time. */
function bangkokClock(d: Date) {
  const local = new Date(d.getTime() + BANGKOK_OFFSET_MS);
  return { weekday: local.getUTCDay(), date: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

/** Returns an error message, or null when the whole appointment falls inside opening hours. */
export function validateClinicHours({ startAt, endAt }: TimeRange): string | null {
  const start = bangkokClock(startAt);
  const end = bangkokClock(endAt);
  if (start.weekday === CLINIC_HOURS.closedWeekday) return 'คลินิกปิดทำการวันอาทิตย์';
  const endMinutes = end.date === start.date ? end.minutes : 24 * 60 + end.minutes;
  if (start.minutes < CLINIC_HOURS.open || endMinutes > CLINIC_HOURS.close) {
    return 'นัดหมายต้องอยู่ในเวลาทำการ 08:00–20:00 น.';
  }
  return null;
}

/**
 * Allowed status changes. Cancelled, arrived and no-show are final: a no-show patient who turns up later
 * gets a new appointment, which keeps the no-show statistics honest.
 */
export const STATUS_TRANSITIONS: Readonly<Record<AppointmentStatus, readonly AppointmentStatus[]>> = {
  PENDING: [AppointmentStatus.CONFIRMED, AppointmentStatus.ARRIVED, AppointmentStatus.NO_SHOW, AppointmentStatus.CANCELLED],
  CONFIRMED: [AppointmentStatus.ARRIVED, AppointmentStatus.NO_SHOW, AppointmentStatus.CANCELLED],
  ARRIVED: [],
  NO_SHOW: [],
  CANCELLED: [],
};

export function canTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}

/** Only appointments that haven't happened yet can be moved. */
export function canReschedule(status: AppointmentStatus): boolean {
  return status === AppointmentStatus.PENDING || status === AppointmentStatus.CONFIRMED;
}

/** Returns an error message, or null when `to` is allowed right now. */
export function validateStatusChange(
  appointment: { status: AppointmentStatus; startAt: Date },
  to: AppointmentStatus,
  now = new Date(),
): string | null {
  if (!canTransition(appointment.status, to)) return 'ไม่สามารถเปลี่ยนสถานะนัดหมายนี้ได้';
  // You can only know someone didn't come once their appointment time has started.
  if (to === AppointmentStatus.NO_SHOW && now < appointment.startAt) {
    return 'บันทึก "ไม่มาตามนัด" ได้หลังถึงเวลานัดแล้วเท่านั้น';
  }
  return null;
}
