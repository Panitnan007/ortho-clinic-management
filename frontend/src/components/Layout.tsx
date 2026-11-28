import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { CalendarDays, ClipboardList, LayoutDashboard, LogOut, Menu, Moon, Sun, Users, UserCog, Wallet, X } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { roleLabel } from '@/lib/format'
import type { Role } from '@/lib/types'
import { cx } from './ui'

interface NavItem {
  to: string
  label: string
  icon: typeof Users
  roles: Role[]
}

/** Each role only sees the menus for its job. The API enforces the same rules server-side. */
const NAV: NavItem[] = [
  { to: '/', label: 'แดชบอร์ด', icon: LayoutDashboard, roles: ['ADMIN', 'DENTIST', 'STAFF'] },
  { to: '/appointments', label: 'นัดหมาย', icon: CalendarDays, roles: ['ADMIN', 'DENTIST', 'STAFF'] },
  { to: '/patients', label: 'คนไข้', icon: Users, roles: ['ADMIN', 'DENTIST', 'STAFF'] },
  { to: '/treatments', label: 'แผนการรักษา', icon: ClipboardList, roles: ['ADMIN', 'DENTIST'] },
  { to: '/billing', label: 'การเงิน', icon: Wallet, roles: ['ADMIN', 'STAFF'] },
  { to: '/users', label: 'ผู้ใช้งาน', icon: UserCog, roles: ['ADMIN'] },
]

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = () => {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    localStorage.theme = next ? 'dark' : 'light'
    setDark(next)
  }
  return { dark, toggle }
}

export function Layout() {
  const { user, logout, can } = useAuth()
  const { dark, toggle } = useTheme()
  const [mobileOpen, setMobileOpen] = useState(false)
  const items = NAV.filter((n) => can(...n.roles))

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-3">
      <div className="mb-4 flex items-center gap-2 px-2 py-2">
        <div className="grid size-9 place-items-center rounded-lg bg-brand-600 text-lg font-bold text-white">O</div>
        <div>
          <p className="font-semibold leading-tight text-slate-900 dark:text-white">OrthoCare</p>
          <p className="text-xs text-slate-500">คลินิกจัดฟัน</p>
        </div>
      </div>
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            cx(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-brand-50 text-brand-700 dark:bg-brand-700/20 dark:text-brand-100'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
            )
          }
        >
          <Icon className="size-4.5" />
          {label}
        </NavLink>
      ))}
    </nav>
  )

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">{sidebar}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl dark:bg-slate-900">
            <button className="absolute top-4 right-3 p-1 text-slate-400" onClick={() => setMobileOpen(false)} aria-label="ปิดเมนู">
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
          <button className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800" onClick={() => setMobileOpen(true)} aria-label="เปิดเมนู">
            <Menu className="size-5" />
          </button>
          <div className="flex-1" />
          <button onClick={toggle} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="สลับโหมดมืด">
            {dark ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
          </button>
          <div className="text-right text-sm leading-tight">
            <p className="font-medium text-slate-900 dark:text-white">{user?.fullName}</p>
            <p className="text-xs text-slate-500">{user && roleLabel[user.role]}</p>
          </div>
          <button onClick={logout} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800" aria-label="ออกจากระบบ" title="ออกจากระบบ">
            <LogOut className="size-4.5" />
          </button>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
