import { AppointmentStatus as S } from '../generated/prisma/enums.js';
import {
  canReschedule,
  canTransition,
  findConflicts,
  rangesOverlap,
  validateStatusChange,
  validateClinicHours,
  validateTimeRange,
  type ExistingAppointment,
} from './appointments.rules.js';

/** 10:00 → Date on a fixed future day */
const at = (hm: string) => new Date(`2030-01-15T${hm}:00+07:00`);
const range = (from: string, to: string) => ({ startAt: at(from), endAt: at(to) });
const appt = (id: number, from: string, to: string, status: S = S.CONFIRMED): ExistingAppointment => ({ id, status, ...range(from, to) });

describe('rangesOverlap', () => {
  const base = range('10:00', '10:30');

  it.each([
    ['identical', '10:00', '10:30', true],
    ['starts inside', '10:15', '10:45', true],
    ['ends inside', '09:45', '10:15', true],
    ['contains it', '09:00', '11:00', true],
    ['inside it', '10:10', '10:20', true],
    ['1 minute overlap at the end', '10:29', '11:00', true],
    ['back-to-back after', '10:30', '11:00', false],
    ['back-to-back before', '09:30', '10:00', false],
    ['well before', '08:00', '09:00', false],
    ['well after', '11:00', '12:00', false],
  ])('%s (%s–%s) → %s', (_, from, to, expected) => {
    expect(rangesOverlap(base, range(from, to))).toBe(expected);
    expect(rangesOverlap(range(from, to), base)).toBe(expected); // symmetric
  });
});

describe('findConflicts', () => {
  const existing = [
    appt(1, '09:00', '09:30'),
    appt(2, '10:00', '10:30'),
    appt(3, '10:30', '11:00', S.PENDING),
    appt(4, '11:00', '11:30', S.CANCELLED),
    appt(5, '11:30', '12:00', S.NO_SHOW),
    appt(6, '13:00', '13:30', S.ARRIVED),
  ];

  it('finds every active appointment in the slot', () => {
    expect(findConflicts(range('10:15', '10:45'), existing).map((a) => a.id)).toEqual([2, 3]);
  });

  it('allows a booking that fits exactly between two others', () => {
    expect(findConflicts(range('09:30', '10:00'), existing)).toEqual([]);
  });

  it('ignores cancelled and no-show appointments — their slot is free again', () => {
    expect(findConflicts(range('11:00', '12:00'), existing)).toEqual([]);
  });

  it('counts arrived patients as occupying the chair', () => {
    expect(findConflicts(range('13:15', '13:45'), existing).map((a) => a.id)).toEqual([6]);
  });

  it('does not report an appointment clashing with itself when rescheduling', () => {
    // move #2 by 10 minutes: overlaps only its own old slot
    expect(findConflicts(range('09:50', '10:20'), existing, 2)).toEqual([]);
    // move #2 into #3's slot: real clash
    expect(findConflicts(range('10:20', '10:50'), existing, 2).map((a) => a.id)).toEqual([3]);
  });
});

describe('validateTimeRange', () => {
  const now = at('08:00');

  it('accepts a normal appointment', () => {
    expect(validateTimeRange(range('10:00', '10:30'), now)).toBeNull();
  });

  it.each([
    ['end before start', '10:30', '10:00', 'หลังเวลาเริ่ม'],
    ['zero length', '10:00', '10:00', 'หลังเวลาเริ่ม'],
    ['too short', '10:00', '10:05', 'อย่างน้อย'],
    ['too long', '09:00', '13:30', 'ไม่เกิน'],
    ['in the past', '07:00', '07:30', 'ย้อนหลัง'],
  ])('rejects %s', (_, from, to, message) => {
    expect(validateTimeRange(range(from, to), now)).toContain(message);
  });

  it('rejects invalid dates', () => {
    expect(validateTimeRange({ startAt: new Date('x'), endAt: at('10:00') }, now)).not.toBeNull();
  });
});

describe('status transitions', () => {
  it.each([
    [S.PENDING, S.CONFIRMED, true],
    [S.PENDING, S.ARRIVED, true], // walk-in confirmation at the desk
    [S.PENDING, S.CANCELLED, true],
    [S.CONFIRMED, S.ARRIVED, true],
    [S.CONFIRMED, S.NO_SHOW, true],
    [S.CONFIRMED, S.CANCELLED, true],
    [S.CONFIRMED, S.PENDING, false],
    [S.CANCELLED, S.CONFIRMED, false],
    [S.CANCELLED, S.ARRIVED, false],
    [S.ARRIVED, S.NO_SHOW, false],
    [S.NO_SHOW, S.ARRIVED, false],
    [S.ARRIVED, S.CANCELLED, false],
  ])('%s → %s : %s', (from, to, allowed) => {
    expect(canTransition(from, to)).toBe(allowed);
  });

  it('only upcoming appointments can be rescheduled', () => {
    expect(canReschedule(S.PENDING)).toBe(true);
    expect(canReschedule(S.CONFIRMED)).toBe(true);
    for (const s of [S.ARRIVED, S.NO_SHOW, S.CANCELLED]) expect(canReschedule(s)).toBe(false);
  });

  it('a no-show can only be recorded once the appointment time has started', () => {
    const a = { status: S.CONFIRMED, startAt: at('10:00') };
    expect(validateStatusChange(a, S.NO_SHOW, at('09:59'))).toContain('หลังถึงเวลานัด');
    expect(validateStatusChange(a, S.NO_SHOW, at('10:00'))).toBeNull();
    expect(validateStatusChange(a, S.ARRIVED, at('09:30'))).toBeNull(); // early arrival is fine
  });

  it('explains a forbidden change', () => {
    expect(validateStatusChange({ status: S.CANCELLED, startAt: at('10:00') }, S.CONFIRMED)).toContain('ไม่สามารถ');
  });
});

describe('validateClinicHours (Mon–Sat 08:00–20:00 Bangkok)', () => {
  const on = (day: string, from: string, to: string) => ({ startAt: new Date(`${day}T${from}:00+07:00`), endAt: new Date(`${day}T${to}:00+07:00`) });

  it.each([
    ['opening time', '2030-01-15', '08:00', '08:30'],
    ['ends exactly at closing', '2030-01-15', '19:30', '20:00'],
    ['Saturday', '2030-01-19', '10:00', '10:30'],
  ])('accepts %s', (_, day, from, to) => {
    expect(validateClinicHours(on(day, from, to))).toBeNull();
  });

  it.each([
    ['Sunday', '2030-01-20', '10:00', '10:30', 'วันอาทิตย์'],
    ['before opening', '2030-01-15', '07:30', '08:00', 'เวลาทำการ'],
    ['runs past closing', '2030-01-15', '19:45', '20:15', 'เวลาทำการ'],
    ['in the middle of the night', '2030-01-15', '03:00', '03:30', 'เวลาทำการ'],
  ])('rejects %s', (_, day, from, to, message) => {
    expect(validateClinicHours(on(day, from, to))).toContain(message);
  });

  it('reads the weekday and time in Bangkok, not UTC', () => {
    // 2030-01-21 is a Monday; 01:00Z = 08:00 Bangkok
    expect(validateClinicHours({ startAt: new Date('2030-01-21T01:00:00Z'), endAt: new Date('2030-01-21T01:30:00Z') })).toBeNull();
    // Sunday 2030-01-20 23:00Z is Monday 06:00 Bangkok — closed because it's before 08:00, not because of the UTC weekday
    expect(validateClinicHours({ startAt: new Date('2030-01-20T23:00:00Z'), endAt: new Date('2030-01-20T23:30:00Z') })).toContain('เวลาทำการ');
  });
});
