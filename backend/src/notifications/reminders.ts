/**
 * Appointment reminder rules — pure functions, unit tested in reminders.spec.ts.
 * Nothing is really sent: the service records each message and logs it (a simulated SMS / e-mail gateway).
 */

export type Channel = 'SMS' | 'EMAIL';

export interface ReminderTarget {
  appointmentId: number;
  status: string;
  startAt: Date;
  endAt: Date;
  patient: { firstName: string; lastName: string; phone: string; email: string | null };
  dentistName: string;
}

export interface ReminderMessage {
  appointmentId: number;
  channel: Channel;
  recipient: string;
  message: string;
}

/** Only upcoming appointments get a reminder — not cancelled, no-show or already seen */
const REMINDABLE = ['PENDING', 'CONFIRMED'];

const bangkok = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', ...opts }).format(d);

/** "วันจันทร์ที่ 30 พฤศจิกายน 2569" (th-TH formats the Buddhist-era year and "ที่" itself) */
export const thaiDate = (d: Date) => bangkok(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** "10:00" */
export const thaiTime = (d: Date) => bangkok(d, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Builds the messages for one appointment: SMS to the phone always, e-mail when the patient has one. */
export function remindersFor(t: ReminderTarget, clinic: { name: string; phone: string }): ReminderMessage[] {
  if (!REMINDABLE.includes(t.status)) return [];
  const when = `${thaiDate(t.startAt)} เวลา ${thaiTime(t.startAt)}–${thaiTime(t.endAt)} น.`;
  const confirmHint = t.status === 'PENDING' ? ' กรุณายืนยันนัด' : '';

  const out: ReminderMessage[] = [
    {
      appointmentId: t.appointmentId,
      channel: 'SMS',
      recipient: t.patient.phone,
      // SMS: short, one line
      message: `${clinic.name}: เตือนนัดคุณ${t.patient.firstName} ${when} กับ ${t.dentistName}${confirmHint} หากเลื่อนนัดโทร ${clinic.phone}`,
    },
  ];
  if (t.patient.email) {
    out.push({
      appointmentId: t.appointmentId,
      channel: 'EMAIL',
      recipient: t.patient.email,
      message: [
        `เรียน คุณ${t.patient.firstName} ${t.patient.lastName}`,
        '',
        `${clinic.name} ขอเตือนนัดหมายของท่าน`,
        `วันเวลา: ${when}`,
        `ทันตแพทย์: ${t.dentistName}`,
        '',
        `${t.status === 'PENDING' ? 'กรุณายืนยันนัดหรือ' : 'หาก'}ต้องการเลื่อนนัด โทร ${clinic.phone}`,
        'กรุณามาก่อนเวลานัด 10 นาที',
      ].join('\n'),
    });
  }
  return out;
}

/** Bangkok calendar day [start, end) as instants, for "appointments on date X" */
export function bangkokDayRange(date: string): { from: Date; to: Date } {
  const from = new Date(`${date}T00:00:00+07:00`);
  return { from, to: new Date(from.getTime() + 86_400_000) };
}

/** YYYY-MM-DD in Bangkok, `days` from `now` */
export function bangkokDate(now: Date, days = 0): string {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(now);
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** The daily run sends tomorrow's reminders once it is past this Bangkok hour */
export const DAILY_RUN_HOUR = 18;
export const bangkokHour = (now: Date) => Number(bangkok(now, { hour: '2-digit', hourCycle: 'h23' }));
