import { BellRing, CalendarDays, ClipboardList, History, LayoutDashboard, UserCog, Users, Wallet } from 'lucide-react'

/**
 * Each page has its own soft accent colour, so the menu icon, the page title badge and the card headings
 * tell at a glance which part of the system you are in. Colours are defined in index.css (`[data-accent]`).
 */
export type Accent = 'indigo' | 'sky' | 'teal' | 'amber' | 'violet' | 'emerald' | 'rose' | 'cyan'

export const PAGES = {
  '/': { label: 'ภาพรวม', icon: LayoutDashboard, accent: 'indigo' },
  '/appointments': { label: 'ตารางนัดหมาย', icon: CalendarDays, accent: 'sky' },
  '/patients': { label: 'คนไข้', icon: Users, accent: 'teal' },
  '/notifications': { label: 'แจ้งเตือนนัด', icon: BellRing, accent: 'amber' },
  '/treatments': { label: 'แผนการรักษา', icon: ClipboardList, accent: 'violet' },
  '/billing': { label: 'รับชำระเงิน', icon: Wallet, accent: 'emerald' },
  '/users': { label: 'ผู้ใช้งานระบบ', icon: UserCog, accent: 'rose' },
  '/audit': { label: 'ประวัติการใช้งาน', icon: History, accent: 'cyan' },
} as const satisfies Record<string, { label: string; icon: typeof Users; accent: Accent }>

export type PagePath = keyof typeof PAGES

/** The page a URL belongs to: `/patients/2?tab=billing` → `/patients`. */
export function pageOf(pathname: string) {
  const root = ('/' + (pathname.split('/')[1] ?? '')) as PagePath
  return PAGES[root] ?? PAGES['/']
}
