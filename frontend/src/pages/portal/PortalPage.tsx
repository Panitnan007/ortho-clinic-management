import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, CalendarDays, Clock, KeyRound, LogOut, MapPin, Moon, Phone, Receipt as ReceiptIcon, Stethoscope, Sun, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { appointmentStatusLabel, dayjs, fmtDate, fmtMoney, fmtTime, paymentMethodLabel, planTypeLabel } from '@/lib/format'
import type { AppointmentStatus, PaymentMethod, PlanStatus, PlanType } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Card, CardHeader, EmptyState, Logo, Spinner, Status, Tag, cx } from '@/components/ui'
import { statusTone } from '../appointments/shared'
import { ChangePasswordModal } from '@/components/ChangePasswordModal'

interface PortalAppointment {
  id: number
  startAt: string
  endAt: string
  status: AppointmentStatus
  reason: string | null
  dentist: { fullName: string }
}
interface PortalData {
  patient: { id: number; hn: string; firstName: string; lastName: string; nickname: string | null; phone: string }
  clinic: { name: string; address: string; phone: string }
  upcoming: PortalAppointment[]
  recent: PortalAppointment[]
  balance: { billed: number; paid: number; outstanding: number; overdueAmount: number; overdueCount: number; nextDue: { dueDate: string; amount: number } | null }
  plans: {
    id: number
    type: PlanType
    title: string | null
    status: PlanStatus
    totalPrice: number
    installmentCount: number
    installments: { id: number; seq: number; dueDate: string; amount: number; paid: number; outstanding: number; state: string }[]
  }[]
  payments: { id: number; receiptNo: string; paidAt: string; amount: number; method: PaymentMethod; items: { label: string; amount: number }[] }[]
}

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

/**
 * The patient portal: a patient signs in and sees their own next appointment, what they owe and when,
 * and their receipts. Read-only, one column, made for a phone.
 */
export function PortalPage() {
  const { user, logout } = useAuth()
  const { dark, toggle } = useTheme()
  const [changingPw, setChangingPw] = useState(false)
  const { data, isLoading, isError } = useQuery({ queryKey: ['portal'], queryFn: () => api.get<PortalData>('/portal/me').then((r) => r.data) })

  const today = dayjs().format('YYYY-MM-DD')
  const next = data?.upcoming[0]
  const later = data?.upcoming.slice(1) ?? []
  // Installments still owed, oldest first: overdue ones, then the next few
  const owed = (data?.plans ?? [])
    .flatMap((p) => p.installments.filter((i) => i.outstanding > 0).map((i) => ({ ...i, plan: p })))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const owedShown = [...owed.filter((i) => i.dueDate < today), ...owed.filter((i) => i.dueDate >= today).slice(0, 3)]
  const b = data?.balance
  const pct = b?.billed ? Math.round((b.paid / b.billed) * 100) : 0

  return (
    <div data-accent="teal" className="min-h-screen bg-slate-100 dark:bg-slate-950">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2.5 px-4">
          <span className="grid size-9 place-items-center rounded-md bg-brand-600 text-white dark:bg-brand-500">
            <Logo className="size-5.5" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-semibold text-slate-900 dark:text-white">OrthoCare</p>
            <p className="truncate text-[0.8rem] text-slate-500">พอร์ทัลคนไข้</p>
          </div>
          <button onClick={() => setChangingPw(true)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="เปลี่ยนรหัสผ่าน" title="เปลี่ยนรหัสผ่าน">
            <KeyRound className="size-5" />
          </button>
          <button onClick={toggle} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={dark ? 'โหมดสว่าง' : 'โหมดมืด'}>
            {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>
          <button onClick={logout} className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-800 dark:text-slate-300 dark:hover:border-rose-900 dark:hover:bg-rose-950">
            <LogOut className="size-4" /> ออกจากระบบ
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl animate-page-in space-y-4 px-4 py-5">
        {isLoading ? (
          <Spinner />
        ) : isError || !data || !b ? (
          <Card>
            <EmptyState title="ไม่สามารถโหลดข้อมูลได้" hint="กรุณาลองใหม่ หรือติดต่อคลินิก" />
          </Card>
        ) : (
          <>
            <div>
              <h1 className="text-[1.5rem] leading-tight font-semibold text-slate-900 dark:text-white">
                สวัสดีคุณ{data.patient.firstName}
                {data.patient.nickname && <span className="font-normal text-slate-500"> ({data.patient.nickname})</span>}
              </h1>
              <p className="num text-slate-500">
                {data.patient.firstName} {data.patient.lastName} · <span className="font-mono">{data.patient.hn}</span>
                {user && user.fullName !== `${data.patient.firstName} ${data.patient.lastName}` && ` · ${user.fullName}`}
              </p>
            </div>

            {/* Next appointment — the first thing a patient looks for */}
            <section data-accent="sky" className="overflow-hidden rounded-xl border border-(--accent)/30 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-2 bg-(--accent)/10 px-4 py-2.5 text-(--accent) dark:bg-(--accent)/15">
                <CalendarClock className="size-5" />
                <h2 className="font-semibold">นัดครั้งถัดไป</h2>
              </div>
              {next ? (
                <div className="num space-y-1.5 px-4 py-4">
                  <p className="text-[1.35rem] leading-snug font-semibold text-slate-900 dark:text-white">{dayjs(next.startAt).format('dddd D MMMM BBBB')}</p>
                  <p className="flex items-center gap-2 text-lg text-slate-800 dark:text-slate-200">
                    <Clock className="size-5 text-slate-400" /> {fmtTime(next.startAt)}–{fmtTime(next.endAt)} น.
                    <span className="text-sm text-slate-500">({dayjs(next.startAt).startOf('day').diff(dayjs().startOf('day'), 'day') === 0 ? 'วันนี้' : `อีก ${dayjs(next.startAt).startOf('day').diff(dayjs().startOf('day'), 'day')} วัน`})</span>
                  </p>
                  <p className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <Stethoscope className="size-5 text-slate-400" /> {next.dentist.fullName}
                    {next.reason && <span className="text-slate-500">· {next.reason}</span>}
                  </p>
                  <Status tone={statusTone[next.status]}>{appointmentStatusLabel[next.status]}</Status>
                  <p className="pt-1 text-sm text-slate-500">ต้องการเลื่อนนัด กรุณาโทร {data.clinic.phone}</p>
                </div>
              ) : (
                <p className="px-4 py-5 text-slate-500">ยังไม่มีนัดครั้งถัดไป · ติดต่อคลินิก {data.clinic.phone}</p>
              )}
            </section>

            {/* Balance */}
            <Card className={cx(b.overdueAmount > 0 && 'border-rose-300 dark:border-rose-500/50')}>
              <CardHeader title="ยอดค่ารักษา" />
              <div className="num grid grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-3">
                <div>
                  <p className="text-sm text-slate-500">คงเหลือที่ต้องชำระ</p>
                  <p className="text-2xl font-semibold text-slate-900 dark:text-white">{fmtMoney(b.outstanding)}</p>
                  <p className="text-sm text-slate-500">บาท</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500">ชำระแล้ว</p>
                  <p className="text-xl font-semibold text-slate-900 dark:text-white">{fmtMoney(b.paid)}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-sm text-slate-500">{pct}% ของ {fmtMoney(b.billed)}</p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  {b.overdueAmount > 0 ? (
                    <>
                      <p className="flex items-center gap-1 text-sm text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="size-4" /> เกินกำหนด {b.overdueCount} งวด
                      </p>
                      <p className="text-xl font-semibold text-rose-600 dark:text-rose-400">{fmtMoney(b.overdueAmount)} บาท</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-slate-500">ครบกำหนดถัดไป</p>
                      <p className="text-lg font-semibold text-slate-900 dark:text-white">{b.nextDue ? fmtDate(b.nextDue.dueDate) : 'ไม่มี'}</p>
                      {b.nextDue && <p className="text-sm text-slate-500">{fmtMoney(b.nextDue.amount)} บาท</p>}
                    </>
                  )}
                </div>
              </div>
              {owedShown.length > 0 && (
                <ul className="divide-y divide-slate-100 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {owedShown.map((i) => {
                    const overdue = i.dueDate < today
                    return (
                      <li key={i.id} className={cx('num flex items-center gap-3 px-4 py-2.5', overdue && 'bg-rose-50/60 dark:bg-rose-500/10')}>
                        <Wallet className="size-4 shrink-0 text-slate-400" />
                        <span className="min-w-0 flex-1 leading-snug">
                          <span className="block font-medium text-slate-900 dark:text-slate-100">
                            {i.seq === 0 ? 'เงินดาวน์' : `งวดที่ ${i.seq}/${i.plan.installmentCount}`} · {planTypeLabel[i.plan.type]}
                          </span>
                          <span className="block text-sm text-slate-500">ครบกำหนด {fmtDate(i.dueDate)}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-medium">{fmtMoney(i.outstanding)}</span>
                          {overdue ? <Tag tone="red">เกินกำหนด</Tag> : i.dueDate === today ? <Tag tone="amber">วันนี้</Tag> : null}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>

            {/* Other upcoming appointments */}
            {later.length > 0 && (
              <Card>
                <CardHeader title="นัดหมายที่จะถึง" />
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {later.map((a) => (
                    <li key={a.id} className="num flex items-center gap-3 px-4 py-2.5">
                      <CalendarDays className="size-4 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block font-medium text-slate-900 dark:text-slate-100">
                          {dayjs(a.startAt).format('ddd D MMM BBBB')} · {fmtTime(a.startAt)}–{fmtTime(a.endAt)} น.
                        </span>
                        <span className="block truncate text-sm text-slate-500">
                          {a.dentist.fullName}
                          {a.reason && ` · ${a.reason}`}
                        </span>
                      </span>
                      <Status tone={statusTone[a.status]}>{appointmentStatusLabel[a.status]}</Status>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {/* Receipts */}
            <Card>
              <CardHeader title="ใบเสร็จรับเงิน" />
              {data.payments.length === 0 ? (
                <EmptyState title="ยังไม่มีการชำระเงิน" />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.payments.slice(0, 12).map((p) => (
                    <li key={p.id}>
                      <Link to={`/portal/receipts/${p.id}`} className="num flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <ReceiptIcon className="size-4 shrink-0 text-slate-400" />
                        <span className="min-w-0 flex-1 leading-snug">
                          <span className="block font-medium text-slate-900 dark:text-slate-100">{p.receiptNo}</span>
                          <span className="block truncate text-sm text-slate-500">
                            {fmtDate(p.paidAt)} · {paymentMethodLabel[p.method]} · {p.items.map((it) => it.label).join(', ')}
                          </span>
                        </span>
                        <span className="shrink-0 font-medium">{fmtMoney(p.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Recent visits (came / missed) */}
            {data.recent.length > 0 && (
              <Card>
                <CardHeader title="ประวัติการมาตามนัด" />
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recent.map((a) => (
                    <li key={a.id} className="num flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="leading-snug">
                        <span className="block text-slate-900 dark:text-slate-100">{dayjs(a.startAt).format('ddd D MMM BBBB · HH:mm')} น.</span>
                        <span className="block text-sm text-slate-500">{a.reason ?? a.dentist.fullName}</span>
                      </span>
                      <Status tone={statusTone[a.status]}>{appointmentStatusLabel[a.status]}</Status>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <footer className="space-y-1 px-1 pt-2 pb-6 text-sm text-slate-500">
              <p className="font-medium text-slate-700 dark:text-slate-300">{data.clinic.name}</p>
              <p className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 size-4 shrink-0" /> {data.clinic.address}
              </p>
              <p className="flex items-center gap-1.5">
                <Phone className="size-4 shrink-0" /> <a href={`tel:${data.clinic.phone.replace(/\D/g, '')}`} className="hover:underline">{data.clinic.phone}</a>
              </p>
            </footer>
          </>
        )}
      </main>
      <ChangePasswordModal open={changingPw} onClose={() => setChangingPw(false)} />
    </div>
  )
}
