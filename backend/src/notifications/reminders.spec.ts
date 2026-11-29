import { bangkokDate, bangkokDayRange, bangkokHour, remindersFor, thaiDate, type ReminderTarget } from './reminders.js';

const clinic = { name: 'OrthoCare', phone: '02-123-4567' };
const base: ReminderTarget = {
  appointmentId: 7,
  status: 'CONFIRMED',
  // 30 Nov 2026 10:00–10:30 Bangkok
  startAt: new Date('2026-11-30T03:00:00Z'),
  endAt: new Date('2026-11-30T03:30:00Z'),
  patient: { firstName: 'สมศรี', lastName: 'มีสุข', phone: '0812345678', email: null },
  dentistName: 'ทพ. สมชาย รักฟัน',
};

describe('remindersFor', () => {
  it('sends an SMS with Bangkok date and time', () => {
    const [sms, ...rest] = remindersFor(base, clinic);
    expect(rest).toEqual([]);
    expect(sms).toMatchObject({ appointmentId: 7, channel: 'SMS', recipient: '0812345678' });
    expect(sms.message).toContain('วันจันทร์ที่ 30 พฤศจิกายน 2569 เวลา 10:00–10:30 น.');
    expect(sms.message).toContain('ทพ. สมชาย รักฟัน');
    expect(sms.message).not.toContain('กรุณายืนยันนัด');
  });

  it('adds an e-mail when the patient has one, and asks pending appointments to confirm', () => {
    const msgs = remindersFor({ ...base, status: 'PENDING', patient: { ...base.patient, email: 'a@b.co' } }, clinic);
    expect(msgs.map((m) => m.channel)).toEqual(['SMS', 'EMAIL']);
    expect(msgs[0].message).toContain('กรุณายืนยันนัด');
    expect(msgs[1].recipient).toBe('a@b.co');
    expect(msgs[1].message.split('\n')[0]).toBe('เรียน คุณสมศรี มีสุข');
  });

  it.each(['CANCELLED', 'NO_SHOW', 'ARRIVED'])('sends nothing for %s', (status) => {
    expect(remindersFor({ ...base, status }, clinic)).toEqual([]);
  });
});

describe('Bangkok dates', () => {
  it('a Bangkok day starts at 17:00 UTC the day before', () => {
    const { from, to } = bangkokDayRange('2026-11-30');
    expect(from.toISOString()).toBe('2026-11-29T17:00:00.000Z');
    expect(to.toISOString()).toBe('2026-11-30T17:00:00.000Z');
  });

  it('tomorrow follows the Bangkok calendar, not UTC', () => {
    // 23:30 UTC on the 29th is already 06:30 on the 30th in Bangkok
    const now = new Date('2026-11-29T23:30:00Z');
    expect(bangkokDate(now)).toBe('2026-11-30');
    expect(bangkokDate(now, 1)).toBe('2026-12-01');
    expect(bangkokHour(now)).toBe(6);
  });

  it('formats the weekday and Buddhist-era year', () => {
    expect(thaiDate(new Date('2026-12-31T05:00:00Z'))).toBe('วันพฤหัสบดีที่ 31 ธันวาคม 2569');
  });
});
