import dayjs from 'dayjs'
import 'dayjs/locale/th'
import buddhistEra from 'dayjs/plugin/buddhistEra'
import type { AppointmentStatus, PlanStatus, PlanType, Role } from './types'

dayjs.extend(buddhistEra)
dayjs.locale('th')

export { dayjs }

/** 14 พ.ค. 2551 */
export const fmtDate = (d: string | Date | null | undefined) => (d ? dayjs(d).format('D MMM BBBB') : '-')
/** 14 พ.ค. 2551 09:30 */
export const fmtDateTime = (d: string | Date | null | undefined) => (d ? dayjs(d).format('D MMM BBBB HH:mm') : '-')
export const fmtTime = (d: string | Date) => dayjs(d).format('HH:mm')

const money = new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** 12,500.00 */
export const fmtMoney = (n: number | string | null | undefined) => money.format(Number(n ?? 0))

/** 0812345678 → 081-234-5678 */
export const fmtPhone = (p: string) =>
  p.length === 10 ? `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}` : p.length === 9 ? `${p.slice(0, 2)}-${p.slice(2, 5)}-${p.slice(5)}` : p

export function age(birthDate: string): number {
  return dayjs().diff(dayjs(birthDate), 'year')
}

export const roleLabel: Record<Role, string> = {
  ADMIN: 'ผู้ดูแลระบบ',
  DENTIST: 'ทันตแพทย์',
  STAFF: 'เจ้าหน้าที่',
}

export const planTypeLabel: Record<PlanType, string> = {
  METAL: 'จัดฟันแบบโลหะ',
  CLEAR: 'จัดฟันแบบใส',
  RETAINER: 'รีเทนเนอร์',
}

export const planStatusLabel: Record<PlanStatus, string> = {
  IN_TREATMENT: 'กำลังรักษา',
  RETAINER: 'ใส่รีเทนเนอร์',
  COMPLETED: 'เสร็จสิ้น',
  CANCELLED: 'ยกเลิก',
}

export const appointmentStatusLabel: Record<AppointmentStatus, string> = {
  PENDING: 'รอยืนยัน',
  CONFIRMED: 'ยืนยันแล้ว',
  ARRIVED: 'มาตามนัด',
  NO_SHOW: 'ไม่มาตามนัด',
  CANCELLED: 'ยกเลิก',
}
