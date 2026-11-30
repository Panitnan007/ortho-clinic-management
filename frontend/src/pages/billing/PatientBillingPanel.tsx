import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Ban, FilePlus2, Receipt as ReceiptIcon, Wallet } from 'lucide-react'
import { dayjs, downPercent, fmtDate, fmtDateTime, fmtMoney, paymentMethodLabel, planStatusLabel, planTypeLabel } from '@/lib/format'
import { useAuth } from '@/auth/AuthContext'
import { Button, Card, CardHeader, EmptyState, Spinner, Status, Tag, cx } from '@/components/ui'
import { planStatusTone } from '../treatments/shared'
import { ChargeModal } from './ChargeModal'
import { PaymentModal } from './PaymentModal'
import { VoidModal } from './VoidModal'
import type { Charge } from '@/lib/types'
import { outstandingItems, usePatientBilling } from './shared'

/**
 * A patient's money in one place: balance, what's owed (in payment order), extra charges and receipts.
 * Used by the billing page and by the patient's history page.
 */
/** Long schedules (24 installments) show the next few; the rest behind a toggle */
const DUE_PREVIEW = 6

export function PatientBillingPanel({ patientId, autoPay }: { patientId: number; autoPay?: boolean }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const { data: billing, isLoading } = usePatientBilling(patientId)
  const [paying, setPaying] = useState(false)
  const [charging, setCharging] = useState(false)
  const [showAllDue, setShowAllDue] = useState(false)
  const [voidingCharge, setVoidingCharge] = useState<Charge | null>(null)
  const cashier = can('ADMIN', 'STAFF')
  const canCharge = can('ADMIN', 'STAFF', 'DENTIST')

  // Open the payment form once when arriving with ?pay=1
  const autoOpened = useRef(false)
  useEffect(() => {
    if (autoPay && cashier && billing && billing.summary.outstanding > 0 && !autoOpened.current) {
      autoOpened.current = true
      setPaying(true)
    }
  }, [autoPay, cashier, billing])

  if (isLoading) return <Spinner />
  if (!billing) return <EmptyState title="ไม่พบข้อมูลการเงิน" />

  const s = billing.summary
  const today = dayjs().format('YYYY-MM-DD')
  const due = outstandingItems(billing, today)
  const pct = s.billed ? Math.round((s.paid / s.billed) * 100) : 0
  const plans = billing.plans.filter((p) => p.status !== 'CANCELLED')
  const activeCharges = billing.charges.filter((c) => !c.voidedAt).length

  return (
    // Container queries: the panel lays out by its own width (full page or inside the patient tab)
    <div className="@container space-y-5">
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        <Summary label="ยอดที่เรียกเก็บ" value={fmtMoney(s.billed)} sub={activeCharges ? `รวมค่าใช้จ่ายอื่น ${activeCharges} รายการ` : 'ตามแผนการรักษา'} />
        <Summary label="ชำระแล้ว" value={fmtMoney(s.paid)} sub={`${pct}%`}>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
            <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </Summary>
        <Summary label="คงเหลือ" value={fmtMoney(s.outstanding)} sub={s.nextDue ? `ครบกำหนดถัดไป ${fmtDate(s.nextDue.dueDate)}` : s.outstanding ? undefined : 'ไม่มียอดค้าง'} />
        <Summary label="เกินกำหนด" value={fmtMoney(s.overdueAmount)} sub={s.overdueCount ? `${s.overdueCount} งวด` : 'ไม่มี'} red={s.overdueAmount > 0} />
      </div>

      {/* Plans: price, down payment (% first, then the amount), monthly installments */}
      {plans.length > 0 && (
        <Card>
          <CardHeader title="แผนการรักษา" />
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {plans.map((p) => {
              const down = p.installments.find((i) => i.seq === 0)?.amount ?? 0
              const monthly = p.installments.filter((i) => i.seq > 0)
              const paidCount = monthly.filter((i) => i.state === 'PAID').length
              return (
                <li key={p.id} className="num grid gap-x-6 gap-y-2 px-4 py-3 @3xl:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] @3xl:items-center grid-cols-2">
                  <div className="col-span-2 min-w-0 leading-snug @3xl:col-span-1">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {planTypeLabel[p.type]}
                      {p.title && <span className="font-normal text-slate-500"> · {p.title}</span>}
                    </p>
                    <Status tone={planStatusTone[p.status]}>{planStatusLabel[p.status]}</Status>
                  </div>
                  <Figure label="ราคารวม" value={`${fmtMoney(p.totalPrice)} บาท`} />
                  <Figure label="เงินดาวน์" value={down ? `${downPercent(down, p.totalPrice)} · ${fmtMoney(down)} บาท` : 'ไม่มี'} />
                  <Figure
                    label="ผ่อนชำระ"
                    value={monthly.length ? `${monthly.length} งวด × ${fmtMoney(monthly[0].amount)}` : 'ชำระเต็มจำนวน'}
                    sub={monthly.length ? `ชำระแล้ว ${paidCount}/${monthly.length} งวด` : undefined}
                  />
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-5 @5xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Owed, in the order a payment settles it */}
        <Card className="self-start">
          <CardHeader
            title="รายการค้างชำระ"
            actions={
              <div className="flex flex-wrap justify-end gap-2">
                {canCharge && (
                  <Button variant="secondary" className="h-9 px-3 text-sm" onClick={() => setCharging(true)}>
                    <FilePlus2 className="size-4" /> เพิ่มค่าใช้จ่าย
                  </Button>
                )}
                {cashier && (
                  <Button className="h-9 px-3 text-sm" disabled={s.outstanding <= 0} onClick={() => setPaying(true)}>
                    <Wallet className="size-4" /> รับชำระเงิน
                  </Button>
                )}
              </div>
            }
          />
          {due.length === 0 ? (
            <EmptyState title="ไม่มียอดค้างชำระ" hint="ชำระครบทุกรายการแล้ว" />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {(showAllDue ? due : due.slice(0, DUE_PREVIEW)).map((d, i) => (
                <li
                  key={d.key}
                  style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}
                  className={cx('num flex animate-row-in items-center gap-3 px-4 py-2.5', d.overdue && 'bg-rose-50/60 dark:bg-rose-500/10')}
                >
                  <div className="min-w-0 flex-1 leading-snug">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">{d.label}</p>
                    <p className="truncate text-sm text-slate-500">
                      {d.sub} · ครบกำหนด {fmtDate(d.dueDate)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-medium">{fmtMoney(d.outstanding)}</p>
                    {d.overdue ? (
                      <Tag tone="red">
                        <AlertTriangle className="size-3" /> เกิน {dayjs(today).diff(d.dueDate, 'day')} วัน
                      </Tag>
                    ) : d.dueDate === today ? (
                      <Tag tone="amber">ครบกำหนดวันนี้</Tag>
                    ) : (
                      <span className="text-sm text-slate-500">ยังไม่ถึงกำหนด</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {due.length > DUE_PREVIEW && (
            <button
              onClick={() => setShowAllDue((v) => !v)}
              className="num w-full border-t border-slate-100 py-2.5 text-sm font-medium text-brand-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-brand-300 dark:hover:bg-slate-800/40"
            >
              {showAllDue ? 'แสดงน้อยลง' : `แสดงทั้งหมด ${due.length} รายการ`}
            </button>
          )}
        </Card>

        <div className="space-y-5">
          {/* Receipts */}
          <Card>
            <CardHeader title="ประวัติการชำระเงิน" actions={<span className="num text-sm text-slate-500">{billing.payments.length} ครั้ง</span>} />
            {billing.payments.length === 0 ? (
              <EmptyState title="ยังไม่มีการชำระเงิน" />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {billing.payments.map((p) => (
                  <li key={p.id}>
                    <button
                      disabled={!cashier}
                      onClick={() => navigate(`/billing/receipts/${p.id}`)}
                      className="num flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors enabled:hover:bg-slate-50 dark:enabled:hover:bg-slate-800/40"
                    >
                      <ReceiptIcon className="size-4 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                          {p.receiptNo}
                          {p.voidedAt && <Tag tone="red">ยกเลิกแล้ว</Tag>}
                        </span>
                        <span className="block truncate text-sm text-slate-500">
                          {fmtDateTime(p.paidAt)} · {paymentMethodLabel[p.method]}
                        </span>
                        {/* which installments / charges it paid */}
                        <span className="mt-1 flex flex-wrap gap-1">
                          {p.items.map((it, i) => (
                            <span key={i} className="rounded bg-slate-100 px-1.5 text-[0.8rem] leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {it.label}
                              {p.items.length > 1 && <span className="text-slate-400"> · {fmtMoney(it.amount)}</span>}
                            </span>
                          ))}
                        </span>
                        {p.voidedAt && (
                          <span className="mt-1 block text-sm text-rose-700 dark:text-rose-300">
                            ยกเลิก {fmtDateTime(p.voidedAt)}
                            {p.voidedBy && ` โดย ${p.voidedBy}`} · {p.voidReason}
                          </span>
                        )}
                      </span>
                      <span className={cx('shrink-0 font-medium', p.voidedAt && 'text-slate-400 line-through')}>{fmtMoney(p.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Extra charges */}
          {billing.charges.length > 0 && (
            <Card>
              <CardHeader title="ค่าใช้จ่ายเพิ่มเติม" />
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {billing.charges.map((c) => {
                  const paid = c.paid >= c.amount
                  // Only an unpaid charge can be cancelled (a paid one: cancel its receipt first)
                  const canVoid = cashier && !c.voidedAt && c.paid === 0
                  return (
                    <li key={c.id} className="num flex items-center gap-3 px-4 py-2.5">
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className={cx('block truncate', c.voidedAt && 'text-slate-400 line-through')}>{c.description}</span>
                        <span className="block text-sm text-slate-500">{fmtDate(c.chargeDate)}</span>
                        {c.voidedAt && <span className="block text-sm text-rose-700 dark:text-rose-300">ยกเลิก: {c.voidReason}</span>}
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={cx('block font-medium', c.voidedAt && 'text-slate-400 line-through')}>{fmtMoney(c.amount)}</span>
                        {c.voidedAt ? <Tag tone="red">ยกเลิกแล้ว</Tag> : paid ? <Tag tone="green">ชำระแล้ว</Tag> : c.paid > 0 ? <Tag tone="amber">ชำระบางส่วน</Tag> : <Tag>ยังไม่ชำระ</Tag>}
                      </span>
                      {canVoid && (
                        <button
                          onClick={() => setVoidingCharge(c)}
                          className="shrink-0 rounded p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                          aria-label={`ยกเลิกรายการ ${c.description}`}
                          title="ยกเลิกรายการนี้"
                        >
                          <Ban className="size-4" />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <PaymentModal open={paying} onClose={() => setPaying(false)} billing={billing} onPaid={(r) => navigate(`/billing/receipts/${r.id}`)} />
      <ChargeModal open={charging} onClose={() => setCharging(false)} billing={billing} />
      <VoidModal
        open={!!voidingCharge}
        onClose={() => setVoidingCharge(null)}
        title="ยกเลิกค่าใช้จ่าย"
        what={voidingCharge ? `${voidingCharge.description} · ${fmtMoney(voidingCharge.amount)} บาท` : ''}
        consequence="รายการนี้จะไม่ถูกนับเป็นยอดค้างชำระอีก"
        endpoint={`/charges/${voidingCharge?.id}/void`}
      />
    </div>
  )
}

function Figure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 leading-snug">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="font-medium text-slate-900 dark:text-slate-100">{value}</p>
      {sub && <p className="text-sm text-slate-500">{sub}</p>}
    </div>
  )
}

function Summary({ label, value, sub, red, children }: { label: string; value: string; sub?: string; red?: boolean; children?: React.ReactNode }) {
  return (
    <Card className={cx('p-4', red && 'border-rose-300 dark:border-rose-500/50')}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className={cx('num mt-0.5 text-xl font-semibold', red ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')}>{value}</p>
      {sub && <p className="num truncate text-sm text-slate-500">{sub}</p>}
      {children}
    </Card>
  )
}
