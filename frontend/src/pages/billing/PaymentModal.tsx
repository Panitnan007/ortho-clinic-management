import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Banknote, CreditCard, Landmark } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { dayjs, fmtDate, fmtMoney, paymentMethodLabel } from '@/lib/format'
import type { PatientBilling, PaymentMethod, Receipt } from '@/lib/types'
import { Alert, Button, Field, Input, Modal, Tag, cx } from '@/components/ui'
import { toast } from '@/components/toast'
import { outstandingItems, previewAllocation } from './shared'

const METHODS: { key: PaymentMethod; icon: typeof Banknote }[] = [
  { key: 'CASH', icon: Banknote },
  { key: 'TRANSFER', icon: Landmark },
  { key: 'CARD', icon: CreditCard },
]

/** "4,000.50" / "4000.5" → 4000.5; NaN when not a money amount */
const parseAmount = (s: string) => (/^\d+(\.\d{0,2})?$/.test(s.replace(/,/g, '')) ? Number(s.replace(/,/g, '')) : NaN)

/**
 * Take a payment. The cashier types an amount (or taps a preset) and sees, before saving,
 * exactly which installments and charges it will settle — the same oldest-first rule the server applies.
 */
export function PaymentModal({ open, onClose, billing, onPaid }: { open: boolean; onClose: () => void; billing: PatientBilling; onPaid: (r: Receipt) => void }) {
  const qc = useQueryClient()
  const today = dayjs().format('YYYY-MM-DD')
  const items = useMemo(() => outstandingItems(billing, today), [billing, today])
  const s = billing.summary

  // Presets: what's overdue, overdue + the next item due, everything
  const presets = useMemo(() => {
    const round = (n: number) => Math.round(n * 100) / 100
    const list: { label: string; amount: number }[] = []
    const add = (label: string, amount: number) => amount > 0 && !list.some((p) => p.amount === amount) && list.push({ label, amount: round(amount) })
    // Everything due up to today (overdue + due today) comes first: that's what the desk collects
    const dueNow = round(items.filter((i) => i.dueDate <= today).reduce((sum, i) => sum + i.outstanding, 0))
    const dueToday = items.filter((i) => i.dueDate === today)
    if (dueToday.length) add(s.overdueAmount > 0 ? 'ค้าง + ครบกำหนดวันนี้' : dueToday.length > 1 ? 'ครบกำหนดวันนี้' : dueToday[0].label, dueNow)
    add('ยอดเกินกำหนด', s.overdueAmount)
    const next = items.find((i) => i.dueDate > today)
    if (next) add(dueNow > 0 ? `+ ${next.label}` : next.label, dueNow + next.outstanding)
    add('ชำระทั้งหมด', s.outstanding)
    return list
  }, [items, s, today])

  const [amountText, setAmountText] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmountText(presets[0] ? String(presets[0].amount) : '')
    setMethod('CASH')
    setNote('')
    setSubmitted(false)
    // reset only when the form opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const amount = parseAmount(amountText)
  const error = !amountText
    ? 'กรุณากรอกจำนวนเงิน'
    : Number.isNaN(amount) || amount <= 0
      ? 'จำนวนเงินไม่ถูกต้อง'
      : amount > s.outstanding
        ? `เกินยอดค้างชำระ (${fmtMoney(s.outstanding)} บาท)`
        : undefined
  const preview = error ? [] : previewAllocation(amount, items)

  const pay = useMutation({
    mutationFn: () => api.post<Receipt>('/payments', { patientId: billing.patient.id, amount, method, note: note.trim() || undefined }).then((r) => r.data),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['billing'] })
      qc.invalidateQueries({ queryKey: ['plan'] })
      qc.invalidateQueries({ queryKey: ['plans'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
      qc.invalidateQueries({ queryKey: ['overdue'] })
      toast.success(`รับชำระ ${fmtMoney(r.total)} บาทแล้ว · ใบเสร็จ ${r.receiptNo}`)
      onPaid(r)
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!error) pay.mutate()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`รับชำระเงิน · คุณ${billing.patient.firstName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button form="payment-form" type="submit" loading={pay.isPending} disabled={!!error && submitted}>
            ยืนยันรับชำระ{!error && ` ${fmtMoney(amount)} บาท`}
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={onSubmit} className="space-y-4">
        {pay.isError && <Alert>{errorMessage(pay.error)}</Alert>}

        <div className="num flex items-baseline justify-between rounded-lg bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
          <span className="text-slate-600 dark:text-slate-400">ยอดค้างชำระทั้งหมด</span>
          <span className="text-lg font-semibold text-slate-900 dark:text-white">{fmtMoney(s.outstanding)} บาท</span>
        </div>

        <Field label="จำนวนเงินที่รับ (บาท)" required error={submitted ? error : undefined}>
          <Input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,]/g, ''))}
            className="num text-lg font-semibold"
            aria-invalid={submitted && !!error}
            autoFocus
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setAmountText(String(p.amount))}
                className={cx(
                  'num rounded-full border px-3 py-1 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-95',
                  amount === p.amount
                    ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                {p.label} · {fmtMoney(p.amount)}
              </button>
            ))}
          </div>
        </Field>

        <Field label="ช่องทางชำระ" required>
          <div className="grid grid-cols-3 gap-2">
            {METHODS.map(({ key, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={method === key}
                onClick={() => setMethod(key)}
                className={cx(
                  'flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-95',
                  method === key
                    ? 'border-brand-600 bg-brand-50 font-medium text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                <Icon className="size-5" />
                <span className="text-center leading-tight">{paymentMethodLabel[key]}</span>
              </button>
            ))}
          </div>
        </Field>

        {/* What this payment will settle */}
        {preview.length > 0 && (
          <div className="animate-fade-in">
            <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">ยอดนี้จะตัดชำระ (ยอดเก่าสุดก่อน)</p>
            {/* One box per item: green = paid in full, amber = partly paid */}
            <ul className="space-y-2">
              {preview.map(({ item, take, full }, i) => (
                <li
                  key={item.key}
                  style={{ animationDelay: `${i * 40}ms` }}
                  className={cx(
                    'num flex animate-row-in items-center gap-3 rounded-lg border border-l-4 px-3 py-2.5 text-[0.95rem]',
                    full
                      ? 'border-emerald-200 border-l-emerald-500 bg-emerald-50/70 dark:border-emerald-500/25 dark:border-l-emerald-400 dark:bg-emerald-500/10'
                      : 'border-amber-200 border-l-amber-500 bg-amber-50/70 dark:border-amber-500/25 dark:border-l-amber-400 dark:bg-amber-500/10',
                  )}
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-sm font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900 dark:text-slate-100">{item.label}</span>
                    <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
                      {item.sub} · ครบกำหนด {fmtDate(item.dueDate)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold text-slate-900 dark:text-white">{fmtMoney(take)}</span>
                    {full ? (
                      <Tag tone="green">ครบงวด</Tag>
                    ) : (
                      <span className="text-sm text-amber-700 dark:text-amber-300">บางส่วน · ค้าง {fmtMoney(Math.round((item.outstanding - take) * 100) / 100)}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {!error && amount < s.outstanding && (
              <p className="num mt-1.5 text-sm text-slate-500">คงเหลือหลังชำระ {fmtMoney(Math.round((s.outstanding - amount) * 100) / 100)} บาท</p>
            )}
          </div>
        )}

        <Field label="หมายเหตุ">
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="เช่น เลขอ้างอิงการโอน 4 ตัวท้าย" />
        </Field>
      </form>
    </Modal>
  )
}
