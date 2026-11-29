import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, CalendarDays, ClipboardCheck, Phone, TrendingDown, TrendingUp, UserX, Users, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { appointmentStatusLabel, dayjs, fmtMoney, fmtPhone, fmtTime } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Avatar, Card, CardHeader, EmptyState, Spinner, Status, cx } from '@/components/ui'
import { statusTone } from '../appointments/shared'

interface Dashboard {
  today: string
  appointments: {
    counts: { total: number; pending: number; confirmed: number; arrived: number; noShow: number }
    items: (Appointment & { visit: { id: number } | null })[]
  }
  activePatients: number
  noShows: { last30Days: number; recent: Appointment[] }
  finance: {
    revenue: { thisMonth: number; lastMonth: number; today: number; paymentsToday: number; months: { month: string; total: number }[] }
    outstanding: number
    overdue: number
    overduePatients: number
  } | null
}

/** Home screen: today's work first, then the money picture (admin / staff), then follow-ups. */
export function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<Dashboard>('/dashboard').then((r) => r.data),
    refetchInterval: 60_000,
  })

  if (isLoading || !data) return <Spinner />
  const c = data.appointments.counts
  const f = data.finance
  const hour = dayjs().hour()
  const greeting = hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'
  const change = f && f.revenue.lastMonth > 0 ? Math.round(((f.revenue.thisMonth - f.revenue.lastMonth) / f.revenue.lastMonth) * 100) : null

  return (
    <>
      {/* name in the meta line so the greeting never gets truncated on a phone */}
      <div className="mb-5">
        <h1 className="text-[1.6rem] leading-tight font-semibold text-slate-900 dark:text-white">
          {greeting}, <span className="whitespace-nowrap">{user?.fullName}</span>
        </h1>
        <p className="mt-1 text-slate-500">{dayjs().format('dddd D MMMM BBBB')}</p>
      </div>

      {/* Headline numbers */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          icon={CalendarDays}
          label={user?.role === 'DENTIST' ? 'นัดของฉันวันนี้' : 'นัดวันนี้'}
          value={String(c.total)}
          unit="คิว"
          sub={`มาแล้ว ${c.arrived} · รอ ${c.pending + c.confirmed}${c.noShow ? ` · ไม่มา ${c.noShow}` : ''}`}
          to="/appointments"
        />
        <Kpi icon={Users} label="คนไข้กำลังรักษา" value={String(data.activePatients)} unit="คน" sub="แผนกำลังรักษา / ใส่รีเทนเนอร์" to="/patients" />
        {f ? (
          <>
            <Kpi
              icon={Wallet}
              label="รายได้เดือนนี้"
              value={fmtMoney(f.revenue.thisMonth)}
              unit="บาท"
              sub={
                change === null ? (
                  `วันนี้ ${fmtMoney(f.revenue.today)}`
                ) : (
                  <span className="inline-flex items-center gap-1">
                    {change >= 0 ? <TrendingUp className="size-3.5 text-emerald-600" /> : <TrendingDown className="size-3.5 text-rose-600" />}
                    {change >= 0 ? '+' : ''}
                    {change}% จากเดือนก่อน
                  </span>
                )
              }
              to="/billing"
            />
            <Kpi
              icon={AlertTriangle}
              label="ยอดค้างชำระ"
              value={fmtMoney(f.outstanding)}
              unit="บาท"
              sub={f.overdue > 0 ? `เกินกำหนด ${fmtMoney(f.overdue)} · ${f.overduePatients} คน` : 'ไม่มียอดเกินกำหนด'}
              tone={f.overdue > 0 ? 'red' : undefined}
              to="/billing"
            />
          </>
        ) : (
          <Kpi icon={UserX} label="ไม่มาตามนัด" value={String(data.noShows.last30Days)} unit="ครั้ง" sub="ใน 30 วันที่ผ่านมา" tone={data.noShows.last30Days ? 'red' : undefined} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Today's appointments */}
        <Card className="self-start">
          <CardHeader
            title="นัดหมายวันนี้"
            actions={
              <Link to="/appointments" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
                ตารางนัด <ArrowRight className="size-4" />
              </Link>
            }
          />
          {!data.appointments.items.length ? (
            <EmptyState title="วันนี้ไม่มีนัด" />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.appointments.items.map((a, i) => {
                const now = dayjs()
                const current = now.isAfter(a.startAt) && now.isBefore(a.endAt)
                return (
                  <li key={a.id} style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }} className="animate-row-in">
                    <button
                      onClick={() => navigate(`/patients/${a.patient.id}`)}
                      className={cx('num flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40', current && 'bg-brand-50/60 dark:bg-brand-900/20')}
                    >
                      <span className="w-14 shrink-0 leading-tight">
                        <span className="block font-semibold text-slate-900 dark:text-white">{fmtTime(a.startAt)}</span>
                        <span className="block text-sm text-slate-500">–{fmtTime(a.endAt)}</span>
                      </span>
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block truncate font-medium text-slate-900 dark:text-slate-100">
                          {a.patient.firstName} {a.patient.lastName}
                          {a.patient.nickname && <span className="font-normal text-slate-500"> ({a.patient.nickname})</span>}
                        </span>
                        <span className="block truncate text-sm text-slate-500">{[a.dentist.fullName, a.reason].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-0.5">
                        <Status tone={statusTone[a.status]}>{current && a.status !== 'ARRIVED' ? 'ถึงเวลานัด' : appointmentStatusLabel[a.status]}</Status>
                        {a.visit && (
                          <span className="inline-flex items-center gap-1 text-[0.8rem] text-emerald-700 dark:text-emerald-400">
                            <ClipboardCheck className="size-3.5" /> บันทึกแล้ว
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-5">
          {f && <RevenueChart months={f.revenue.months} today={f.revenue.today} paymentsToday={f.revenue.paymentsToday} />}

          {/* Recent no-shows: who to call back */}
          <Card>
            <CardHeader
              title="ไม่มาตามนัดล่าสุด"
              actions={<span className="num text-sm text-slate-500">30 วัน · {data.noShows.last30Days} ครั้ง</span>}
            />
            {!data.noShows.recent.length ? (
              <EmptyState title="ไม่มีคนไข้ขาดนัดใน 30 วัน" />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.noShows.recent.map((a) => (
                  <li key={a.id} className="num flex items-center gap-3 px-4 py-2.5">
                    <Avatar first={a.patient.firstName} last={a.patient.lastName} />
                    <Link to={`/patients/${a.patient.id}`} className="min-w-0 flex-1 leading-snug">
                      <span className="block truncate font-medium text-slate-900 hover:text-brand-700 dark:text-slate-100 dark:hover:text-brand-300">
                        {a.patient.firstName} {a.patient.lastName}
                      </span>
                      <span className="block truncate text-sm text-slate-500">
                        {dayjs(a.startAt).format('ddd D MMM')} {fmtTime(a.startAt)} น. · {a.dentist.fullName}
                      </span>
                    </Link>
                    <a
                      href={`tel:${a.patient.phone}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-sm text-slate-600 hover:border-brand-400 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300"
                      title="โทรติดตาม"
                    >
                      <Phone className="size-3.5" />
                      <span className="hidden sm:inline">{fmtPhone(a.patient.phone)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  unit,
  sub,
  tone,
  to,
}: {
  icon: typeof Wallet
  label: string
  value: string
  unit: string
  sub?: React.ReactNode
  tone?: 'red'
  to?: string
}) {
  const body = (
    <Card className={cx('h-full p-4 transition-[border-color,box-shadow] duration-150', to && 'hover:border-slate-300 hover:shadow-sm dark:hover:border-slate-600', tone === 'red' && 'border-rose-300 dark:border-rose-500/50')}>
      <p className="flex items-center gap-1.5 text-sm text-slate-500">
        <Icon className={cx('size-4', tone === 'red' ? 'text-rose-500' : 'text-slate-400')} />
        {label}
      </p>
      <p className={cx('num mt-1 text-xl font-semibold tracking-tight sm:text-2xl', tone === 'red' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')}>
        {value} <span className="text-sm font-normal text-slate-500">{unit}</span>
      </p>
      {sub && <p className="num mt-0.5 text-sm text-slate-500">{sub}</p>}
    </Card>
  )
  return to ? (
    <Link to={to} className="block">
      {body}
    </Link>
  ) : (
    body
  )
}

/**
 * Revenue by month — one series, so one hue and no legend (the title names it).
 * Bars grow from a shared baseline with rounded data ends; values in text ink;
 * the current month is labelled, the rest on hover/focus. A table carries the same numbers for screen readers.
 */
function RevenueChart({ months, today, paymentsToday }: { months: { month: string; total: number }[]; today: number; paymentsToday: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(...months.map((m) => m.total), 1)
  const active = hover ?? months.length - 1
  const shown = months[active]

  return (
    <Card>
      <CardHeader title="รายได้ 6 เดือนล่าสุด" actions={<span className="num text-sm text-slate-500">วันนี้ {fmtMoney(today)} · {paymentsToday} ใบเสร็จ</span>} />
      <div className="px-4 pt-3 pb-4">
        {/* Readout for the hovered (or current) month */}
        <p className="num text-sm text-slate-500">
          {dayjs(`${shown.month}-01`).format('MMMM BBBB')}
          <span className="ml-2 text-lg font-semibold text-slate-900 dark:text-white">{fmtMoney(shown.total)}</span> บาท
        </p>
        <div className="mt-3 flex h-40 items-end gap-2 border-b border-slate-200 dark:border-slate-700" aria-hidden>
          {months.map((m, i) => {
            const pct = (m.total / max) * 100
            const isActive = i === active
            return (
              <button
                key={m.month}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onClick={() => setHover(i)}
                // the hit target is the whole column, taller than the bar
                className="group flex h-full flex-1 items-end"
              >
                <span
                  className={cx(
                    'block w-full rounded-t-[4px] transition-[height,background-color] duration-500',
                    isActive ? 'bg-brand-600 dark:bg-brand-400' : 'bg-brand-200 group-hover:bg-brand-300 dark:bg-brand-800 dark:group-hover:bg-brand-700',
                  )}
                  style={{ height: `${Math.max(pct, m.total ? 2 : 0)}%` }}
                />
              </button>
            )
          })}
        </div>
        <div className="mt-1.5 flex gap-2" aria-hidden>
          {months.map((m, i) => (
            <span key={m.month} className={cx('num flex-1 text-center text-[0.8rem]', i === active ? 'font-medium text-slate-800 dark:text-slate-200' : 'text-slate-500')}>
              {dayjs(`${m.month}-01`).format('MMM')}
            </span>
          ))}
        </div>
        <table className="sr-only">
          <caption>รายได้รายเดือน</caption>
          <tbody>
            {months.map((m) => (
              <tr key={m.month}>
                <th>{dayjs(`${m.month}-01`).format('MMMM BBBB')}</th>
                <td>{fmtMoney(m.total)} บาท</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
