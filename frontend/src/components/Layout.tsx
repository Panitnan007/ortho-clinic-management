import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { KeyRound, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { dayjs, roleLabel } from '@/lib/format'
import type { Role } from '@/lib/types'
import { PAGES, pageOf, type PagePath } from '@/lib/pages'
import { Avatar, Logo, cx, usePresence } from './ui'
import { ChangePasswordModal } from './ChangePasswordModal'

interface NavItem {
  to: PagePath
  roles: Role[]
}

/** Each role only sees the menus for its job. The API enforces the same rules server-side. */
const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'งานประจำวัน',
    items: [
      { to: '/', roles: ['ADMIN', 'DENTIST', 'STAFF'] },
      { to: '/appointments', roles: ['ADMIN', 'DENTIST', 'STAFF'] },
      { to: '/patients', roles: ['ADMIN', 'DENTIST', 'STAFF'] },
      { to: '/notifications', roles: ['ADMIN', 'STAFF'] },
    ],
  },
  {
    section: 'การรักษาและการเงิน',
    items: [
      { to: '/treatments', roles: ['ADMIN', 'DENTIST'] },
      { to: '/billing', roles: ['ADMIN', 'STAFF'] },
    ],
  },
  {
    section: 'ตั้งค่า',
    items: [
      { to: '/users', roles: ['ADMIN'] },
      { to: '/audit', roles: ['ADMIN'] },
    ],
  },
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

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-md bg-brand-600 text-white dark:bg-brand-500">
        <Logo className="size-5.5" />
      </span>
      <div className="leading-tight">
        <p className="font-semibold text-slate-900 dark:text-white">OrthoCare</p>
        <p className="text-[0.8rem] text-slate-500">คลินิกทันตกรรมจัดฟัน</p>
      </div>
    </div>
  )
}

export function Layout() {
  const { user, logout, can } = useAuth()
  const { dark, toggle } = useTheme()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [changingPw, setChangingPw] = useState(false)
  const drawer = usePresence(mobileOpen, 180)
  const { pathname } = useLocation()
  const [first = '', last = ''] = (user?.fullName ?? '').replace(/^(ทพ\.|ทพญ\.)\s*/, '').split(' ')

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-4">
        <Brand />
        <p className="mt-4 text-sm text-slate-500">{dayjs().format('[วัน]dddd[ที่] D MMMM BBBB')}</p>
      </div>

      <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-2 pb-4">
        {NAV.map(({ section, items }) => {
          const visible = items.filter((n) => can(...n.roles))
          if (!visible.length) return null
          return (
            <div key={section}>
              <p className="mb-1 px-3 text-[0.78rem] font-medium text-slate-400 dark:text-slate-500">{section}</p>
              {visible.map(({ to }) => {
                const { label, icon: Icon, accent } = PAGES[to]
                return (
                <NavLink
                  key={to}
                  to={to}
                  data-accent={accent}
                  end={to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cx(
                      'relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 transition-[background-color,color,transform] duration-150 active:scale-[0.98]',
                      isActive
                        ? 'bg-(--accent)/10 font-medium text-slate-900 before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-(--accent) dark:bg-(--accent)/15 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200',
                    )
                  }
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-md bg-(--accent)/12 text-(--accent) dark:bg-(--accent)/20">
                    <Icon className="size-[1.05rem]" strokeWidth={1.9} />
                  </span>
                  {label}
                </NavLink>
                )
              })}
            </div>
          )
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <Avatar first={first} last={last} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[0.95rem] font-medium text-slate-900 dark:text-white">{user?.fullName}</p>
            <p className="text-sm text-slate-500">{user && roleLabel[user.role]}</p>
          </div>
          <button onClick={() => setChangingPw(true)} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200" aria-label="เปลี่ยนรหัสผ่าน" title="เปลี่ยนรหัสผ่าน">
            <KeyRound className="size-4" />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <button onClick={toggle} className="flex items-center justify-center gap-1.5 rounded-md border border-slate-200 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            {dark ? 'โหมดสว่าง' : 'โหมดมืด'}
          </button>
          <button onClick={logout} className="flex items-center justify-center gap-1.5 rounded-md border border-slate-200 py-1.5 text-sm text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-800 dark:text-slate-400 dark:hover:border-rose-900 dark:hover:bg-rose-950 dark:hover:text-rose-300">
            <LogOut className="size-4" />
            ออกจากระบบ
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 print:!hidden shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">{sidebar}</aside>

      {/* Mobile drawer */}
      {drawer.mounted && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className={cx('absolute inset-0 bg-black/40 dark:bg-black/70', drawer.closing ? 'animate-fade-out' : 'animate-fade-in')} onClick={() => setMobileOpen(false)} />
          <aside className={cx('absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900', drawer.closing ? 'animate-drawer-out' : 'animate-drawer-in')}>
            <button className="absolute top-5 right-3 rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setMobileOpen(false)} aria-label="ปิดเมนู">
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 print:hidden items-center gap-3 border-b border-slate-200 bg-white px-3 lg:hidden dark:border-slate-800 dark:bg-slate-900">
          <button className="rounded-md p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" onClick={() => setMobileOpen(true)} aria-label="เปิดเมนู">
            <Menu className="size-5" />
          </button>
          <Brand />
        </header>
        <main className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-5 sm:px-8 sm:py-7 print:max-w-none print:p-0">
          {/* Re-keyed per route so each page fades in */}
          <div key={pathname} data-accent={pageOf(pathname).accent} className="animate-page-in">
            <Outlet />
          </div>
        </main>
      </div>
      <ChangePasswordModal open={changingPw} onClose={() => setChangingPw(false)} />
    </div>
  )
}
