import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarCheck, ChevronRight, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { dayjs, fmtMoney, fmtPhone, fmtTime, paymentMethodLabel } from '@/lib/format'
import type { DueTodayRow, OverdueRow, PatientRef, PaymentListRow } from '@/lib/types'
import { Avatar, Button, Card, CardHeader, EmptyState, PageHeader, Spinner, Tag } from '@/components/ui'
import { PatientPicker } from '@/components/PatientPicker'
import { PatientBillingPanel } from './PatientBillingPanel'
import { usePatientBilling } from './shared'

/** Front desk money screen: find a patient to take payment, see who's overdue and today's takings. */
export function BillingPage() {
  const navigate = useNavigate()
  const open = (p: PatientRef | null) => p && navigate(`/billing/patients/${p.id}`)

  const dueToday = useQuery({ queryKey: ['overdue', 'today'], queryFn: () => api.get<DueTodayRow[]>('/billing/due-today').then((r) => r.data) })
  // One row per patient with what falls due today
  const todayByPatient = useMemo(() => {
    const m = new Map<number, { patient: DueTodayRow['patient']; items: DueTodayRow[]; amount: number }>()
    for (const r of dueToday.data ?? []) {
      const cur = m.get(r.patient.id) ?? { patient: r.patient, items: [], amount: 0 }
      cur.items.push(r)
      cur.amount = Math.round((cur.amount + r.outstanding) * 100) / 100
      m.set(r.patient.id, cur)
    }
    return [...m.values()]
  }, [dueToday.data])

  const overdue = useQuery({ queryKey: ['overdue'], queryFn: () => api.get<OverdueRow[]>('/billing/overdue').then((r) => r.data) })
  const todayStart = dayjs().startOf('day')
  const payments = useQuery({
    queryKey: ['payments', 'today', todayStart.format('YYYY-MM-DD')],
    queryFn: () =>
      api.get<PaymentListRow[]>('/payments', { params: { from: todayStart.toISOString(), to: todayStart.add(1, 'day').toISOString() } }).then((r) => r.data),
  })

  // One row per patient: how many installments, how much, how late the oldest is
  const byPatient = useMemo(() => {
    const m = new Map<number, { patient: OverdueRow['patient']; count: number; amount: number; oldest: OverdueRow }>()
    for (const r of overdue.data ?? []) {
      const cur = m.get(r.patient.id)
      if (cur) {
        cur.count++
        cur.amount = Math.round((cur.amount + r.outstanding) * 100) / 100
      } else m.set(r.patient.id, { patient: r.patient, count: 1, amount: r.outstanding, oldest: r })
    }
    return [...m.values()].sort((a, b) => b.oldest.daysOverdue - a.oldest.daysOverdue)
  }, [overdue.data])
  const overdueTotal = byPatient.reduce((s, r) => s + r.amount, 0)
  const todayTotal = (payments.data ?? []).reduce((s, p) => (p.voidedAt ? s : s + p.amount), 0)

  return (
    <>
      <PageHeader title="รับชำระเงิน" />

      <Card className="mb-5 p-4 sm:p-5">
        <label className="mb-1.5 block font-medium text-slate-800 dark:text-slate-200">ค้นหาคนไข้เพื่อรับชำระเงิน</label>
        <div className="max-w-xl">
          <PatientPicker value={null} onChange={open} />
        </div>
      </Card>

      {/* Due today: collect and print a receipt right away */}
      <Card className="mb-5">
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <CalendarCheck className="size-5 text-amber-600 dark:text-amber-400" /> ครบกำหนดชำระวันนี้
            </span>
          }
          actions={todayByPatient.length > 0 && <Tag tone="amber"><span className="num">{todayByPatient.length} คน · {fmtMoney(todayByPatient.reduce((s, r) => s + r.amount, 0))}</span></Tag>}
        />
        {dueToday.isLoading ? (
          <Spinner />
        ) : !todayByPatient.length ? (
          <EmptyState title="วันนี้ไม่มีรายการครบกำหนด" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {todayByPatient.map((r, i) => (
              <li key={r.patient.id} style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} className="num flex animate-row-in flex-wrap items-center gap-3 px-4 py-3">
                <Avatar first={r.patient.firstName} last={r.patient.lastName} />
                <button onClick={() => open(r.patient)} className="min-w-[11rem] flex-1 text-left leading-snug">
                  <span className="block truncate font-medium text-slate-900 hover:text-brand-700 dark:text-slate-100 dark:hover:text-brand-300">
                    {r.patient.firstName} {r.patient.lastName}
                    {r.patient.nickname && <span className="font-normal text-slate-500"> ({r.patient.nickname})</span>}
                  </span>
                  <span className="block truncate text-sm text-slate-500">
                    <span className="font-mono">{r.patient.hn}</span> · {r.items.map((it) => it.label).join(', ')}
                  </span>
                </button>
                {/* wraps under the name on phones */}
                <div className="ml-auto flex items-center gap-3">
                  <span className="font-semibold text-slate-900 dark:text-white">{fmtMoney(r.amount)}</span>
                  <Button className="h-9 px-3 text-sm" onClick={() => navigate(`/billing/patients/${r.patient.id}?pay=1`)}>
                    <Wallet className="size-4" /> รับชำระ
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader
            title="ค้างชำระเกินกำหนด"
            actions={byPatient.length > 0 && <Tag tone="red"><span className="num">{byPatient.length} คน · {fmtMoney(overdueTotal)}</span></Tag>}
          />
          {overdue.isLoading ? (
            <Spinner />
          ) : !byPatient.length ? (
            <EmptyState title="ไม่มีคนไข้ค้างชำระ" />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {byPatient.map((r, i) => (
                <li key={r.patient.id} style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} className="animate-row-in">
                  <button onClick={() => open(r.patient)} className="num flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <Avatar first={r.patient.firstName} last={r.patient.lastName} />
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block truncate font-medium text-slate-900 dark:text-slate-100">
                        {r.patient.firstName} {r.patient.lastName}
                        {r.patient.nickname && <span className="font-normal text-slate-500"> ({r.patient.nickname})</span>}
                      </span>
                      <span className="block truncate text-sm text-slate-500">
                        <span className="font-mono">{r.patient.hn}</span> · {fmtPhone(r.patient.phone)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right leading-snug">
                      <span className="block font-semibold text-rose-600 dark:text-rose-400">{fmtMoney(r.amount)}</span>
                      <span className="block text-sm text-slate-500">
                        {r.count} งวด · นานสุด {r.oldest.daysOverdue} วัน
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="self-start">
          <CardHeader title="รับชำระวันนี้" actions={<span className="num text-sm font-medium">{fmtMoney(todayTotal)} บาท</span>} />
          {payments.isLoading ? (
            <Spinner />
          ) : !payments.data?.length ? (
            <EmptyState title="วันนี้ยังไม่มีการรับชำระ" />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {payments.data.map((p) => (
                <li key={p.id}>
                  <Link to={`/billing/receipts/${p.id}`} className="num flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <span className="w-11 shrink-0 text-sm text-slate-500">{fmtTime(p.paidAt)}</span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block truncate font-medium text-slate-900 dark:text-slate-100">
                        {p.patient.firstName} {p.patient.lastName}
                      </span>
                      <span className="block truncate text-sm text-slate-500">
                        {p.receiptNo} · {paymentMethodLabel[p.method]}
                      </span>
                    </span>
                    {p.voidedAt ? (
                      <span className="shrink-0 text-right">
                        <span className="block font-medium text-slate-400 line-through">{fmtMoney(p.amount)}</span>
                        <Tag tone="red">ยกเลิกแล้ว</Tag>
                      </span>
                    ) : (
                      <span className="shrink-0 font-medium">{fmtMoney(p.amount)}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}

/** /billing/patients/:id */
export function PatientBillingPage() {
  const id = Number(useParams().id)
  // ?pay=1 (from "รับชำระ" on the billing page) opens the payment form straight away
  const [params] = useSearchParams()
  const { data } = usePatientBilling(id)
  const p = data?.patient
  return (
    <>
      <Link to="/billing" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600">
        <ArrowLeft className="size-4" /> รับชำระเงิน
      </Link>
      {p && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Avatar first={p.firstName} last={p.lastName} size="lg" />
          <div className="min-w-0 leading-tight">
            <h1 className="text-[1.6rem] font-semibold text-slate-900 dark:text-white">
              {p.firstName} {p.lastName}
              {p.nickname && <span className="font-normal text-slate-500"> ({p.nickname})</span>}
            </h1>
            <p className="num mt-1 text-sm text-slate-500">
              <span className="font-mono">{p.hn}</span> · {fmtPhone(p.phone)} ·{' '}
              <Link to={`/patients/${p.id}`} className="text-brand-600 hover:underline dark:text-brand-300">ประวัติคนไข้</Link>
            </p>
          </div>
        </div>
      )}
      <PatientBillingPanel patientId={id} autoPay={params.get('pay') === '1'} />
    </>
  )
}
