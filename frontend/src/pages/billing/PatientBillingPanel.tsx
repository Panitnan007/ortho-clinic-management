import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, FilePlus2, Receipt as ReceiptIcon, Wallet } from 'lucide-react'
import { dayjs, fmtDate, fmtDateTime, fmtMoney, paymentMethodLabel } from '@/lib/format'
import { useAuth } from '@/auth/AuthContext'
import { Button, Card, CardHeader, EmptyState, Spinner, Tag, cx } from '@/components/ui'
import { ChargeModal } from './ChargeModal'
import { PaymentModal } from './PaymentModal'
import { outstandingItems, usePatientBilling } from './shared'

/**
 * A patient's money in one place: balance, what's owed (in payment order), extra charges and receipts.
 * Used by the billing page and by the patient's history page.
 */
export function PatientBillingPanel({ patientId }: { patientId: number }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const { data: billing, isLoading } = usePatientBilling(patientId)
  const [paying, setPaying] = useState(false)
  const [charging, setCharging] = useState(false)
  const cashier = can('ADMIN', 'STAFF')
  const canCharge = can('ADMIN', 'STAFF', 'DENTIST')

  if (isLoading) return <Spinner />
  if (!billing) return <EmptyState title="ไม่พบข้อมูลการเงิน" />

  const s = billing.summary
  const today = dayjs().format('YYYY-MM-DD')
  const due = outstandingItems(billing, today)
  const pct = s.billed ? Math.round((s.paid / s.billed) * 100) : 0

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summary label="ยอดที่เรียกเก็บ" value={fmtMoney(s.billed)} sub={billing.charges.length ? `รวมค่าใช้จ่ายอื่น ${billing.charges.length} รายการ` : 'ตามแผนการรักษา'} />
        <Summary label="ชำระแล้ว" value={fmtMoney(s.paid)} sub={`${pct}%`}>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
            <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </Summary>
        <Summary label="คงเหลือ" value={fmtMoney(s.outstanding)} sub={s.nextDue ? `ครบกำหนดถัดไป ${fmtDate(s.nextDue.dueDate)}` : s.outstanding ? undefined : 'ไม่มียอดค้าง'} />
        <Summary label="เกินกำหนด" value={fmtMoney(s.overdueAmount)} sub={s.overdueCount ? `${s.overdueCount} งวด` : 'ไม่มี'} red={s.overdueAmount > 0} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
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
              {due.map((d, i) => (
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
        </Card>

        <div className="space-y-5">
          {/* Receipts */}
          <Card>
            <CardHeader title="ประวัติการชำระเงิน" actions={<span className="num text-sm text-slate-500">{billing.payments.length} ครั้ง</span>} />
            {billing.payments.length === 0 ? (
              <EmptyState title="ยังไม่มีการชำระเงิน" />
            ) : (
              <ul className="thin-scrollbar max-h-[26rem] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {billing.payments.map((p) => (
                  <li key={p.id}>
                    <button
                      disabled={!cashier}
                      onClick={() => navigate(`/billing/receipts/${p.id}`)}
                      className="num flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors enabled:hover:bg-slate-50 dark:enabled:hover:bg-slate-800/40"
                    >
                      <ReceiptIcon className="size-4 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block font-medium text-slate-900 dark:text-slate-100">{p.receiptNo}</span>
                        <span className="block truncate text-sm text-slate-500">
                          {fmtDateTime(p.paidAt)} · {paymentMethodLabel[p.method]}
                        </span>
                      </span>
                      <span className="shrink-0 font-medium">{fmtMoney(p.amount)}</span>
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
                  return (
                    <li key={c.id} className="num flex items-center gap-3 px-4 py-2.5">
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block truncate">{c.description}</span>
                        <span className="block text-sm text-slate-500">{fmtDate(c.chargeDate)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-medium">{fmtMoney(c.amount)}</span>
                        {paid ? <Tag tone="green">ชำระแล้ว</Tag> : c.paid > 0 ? <Tag tone="amber">ชำระบางส่วน</Tag> : <Tag>ยังไม่ชำระ</Tag>}
                      </span>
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
