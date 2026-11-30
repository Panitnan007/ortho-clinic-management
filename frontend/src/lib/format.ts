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
  PATIENT: 'คนไข้',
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

/**
 * Down payment as a share of the price, one decimal when it isn't whole:
 * 20000 of 120000 → "16.7%", 24000 of 120000 → "20%". Rounding to a whole number would read as
 * 17%, which suggests 20,400 — so the decimal stays.
 */
export const downPercent = (down: number, total: number) => {
  if (!(total > 0)) return '0%'
  const pct = Math.round((down / total) * 1000) / 10
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`
}

export const paymentMethodLabel: Record<'CASH' | 'TRANSFER' | 'CARD', string> = {
  CASH: 'เงินสด',
  TRANSFER: 'โอนเงิน',
  CARD: 'บัตรเครดิต/เดบิต',
}

const DIGITS = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
const PLACES = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

/** Up to 999,999 in Thai words (เอ็ด / ยี่ rules applied) */
function thaiBelowMillion(n: number): string {
  const s = String(n)
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i])
    const place = s.length - i - 1
    if (d === 0) continue
    if (place === 1 && d === 1) out += 'สิบ'
    else if (place === 1 && d === 2) out += 'ยี่สิบ'
    else if (place === 0 && d === 1 && s.length > 1) out += 'เอ็ด'
    else out += DIGITS[d] + PLACES[place]
  }
  return out
}

function thaiNumber(n: number): string {
  if (n === 0) return 'ศูนย์'
  const millions = Math.floor(n / 1_000_000)
  const rest = n % 1_000_000
  return (millions ? thaiNumber(millions) + 'ล้าน' : '') + (rest ? thaiBelowMillion(rest) : '')
}

/** 12500.5 → "หนึ่งหมื่นสองพันห้าร้อยบาทห้าสิบสตางค์", 100 → "หนึ่งร้อยบาทถ้วน" — the wording on Thai receipts */
export function bahtText(amount: number): string {
  const satang = Math.round(amount * 100)
  const baht = Math.floor(satang / 100)
  const st = satang % 100
  return `${thaiNumber(baht)}บาท${st ? thaiNumber(st) + 'สตางค์' : 'ถ้วน'}`
}
