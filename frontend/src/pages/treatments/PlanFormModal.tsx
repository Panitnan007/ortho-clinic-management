import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { dayjs, fmtDate, fmtMoney, planTypeLabel } from '@/lib/format'
import type { PatientRef, PlanType, SchedulePreview, TreatmentPlan } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Button, Field, Input, Modal, Textarea, cx } from '@/components/ui'
import { Select } from '@/components/Select'
import { DatePicker } from '@/components/DatePicker'
import { PatientPicker } from '@/components/PatientPicker'
import { toast } from '@/components/toast'
import { useDentists } from '../appointments/shared'
import { installmentLabel } from './shared'

const TYPES: PlanType[] = ['METAL', 'CLEAR', 'RETAINER']
const COUNT_PRESETS = [0, 12, 18, 24, 36]

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Create a treatment plan. The installment schedule is previewed from the server as the user types. */
export function PlanFormModal({
  open,
  onClose,
  patient: fixedPatient,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  patient?: PatientRef
  onCreated?: (p: TreatmentPlan) => void
}) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const { data: dentists = [] } = useDentists()

  const [patient, setPatient] = useState<PatientRef | null>(null)
  const [dentistId, setDentistId] = useState<number | ''>('')
  const [type, setType] = useState<PlanType>('METAL')
  const [title, setTitle] = useState('')
  const [totalPrice, setTotalPrice] = useState('')
  const [downPayment, setDownPayment] = useState('')
  const [downPct, setDownPct] = useState('')
  // Which field the user typed last: a % follows price changes, a baht amount stays put
  const [downSource, setDownSource] = useState<'pct' | 'baht'>('pct')
  const [count, setCount] = useState('24')
  const [startDate, setStartDate] = useState('')
  const [months, setMonths] = useState('24')
  const [note, setNote] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!open) return
    setPatient(fixedPatient ?? null)
    setDentistId(user?.role === 'DENTIST' ? user.id : '')
    setType('METAL')
    setTitle('')
    setTotalPrice('')
    setDownPayment('')
    setDownPct('')
    setDownSource('pct')
    setCount('24')
    setStartDate(dayjs().format('YYYY-MM-DD'))
    setMonths('24')
    setNote('')
    setShowAll(false)
    setSubmitted(false)
  }, [open, fixedPatient, user])

  const money = (s: string) => Number(s.replace(/,/g, ''))

  // Down payment entered as % of the price → whole baht (clinics quote round figures)
  const price = money(totalPrice)
  const pctToBaht = (pct: string, total = price) => (pct && total > 0 ? String(Math.round((total * Number(pct)) / 100)) : '')
  const bahtToPct = (baht: string, total = price) => {
    if (!baht || !(total > 0)) return ''
    const pct = Math.round((money(baht) / total) * 1000) / 10
    return String(pct)
  }
  function onPriceChange(v: string) {
    setTotalPrice(v)
    const total = money(v)
    if (downSource === 'pct') setDownPayment(pctToBaht(downPct, total))
    else setDownPct(bahtToPct(downPayment, total))
  }
  function onPctChange(v: string) {
    setDownSource('pct')
    setDownPct(v)
    setDownPayment(pctToBaht(v))
  }
  function onDownBahtChange(v: string) {
    setDownSource('baht')
    setDownPayment(v)
    setDownPct(bahtToPct(v))
  }
  const pctError = downPct && Number(downPct) > 100 ? 'ไม่เกิน 100%' : undefined
  const input = {
    totalPrice: money(totalPrice),
    downPayment: money(downPayment || '0'),
    installmentCount: Number(count),
    startDate,
  }
  const inputValid = input.totalPrice > 0 && Number.isInteger(input.installmentCount) && !!startDate
  const debounced = useDebounced(input)

  const preview = useQuery({
    queryKey: ['plan-preview', debounced],
    queryFn: () => api.post<SchedulePreview>('/treatment-plans/preview', debounced).then((r) => r.data),
    enabled: open && debounced.totalPrice > 0 && !!debounced.startDate,
    retry: false,
    placeholderData: (prev) => prev,
  })

  const save = useMutation({
    mutationFn: () =>
      api
        .post<TreatmentPlan>('/treatment-plans', {
          ...input,
          patientId: patient!.id,
          dentistId,
          type,
          title: title.trim() || undefined,
          estimatedMonths: Number(months),
          note: note.trim() || undefined,
        })
        .then((r) => r.data),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      qc.invalidateQueries({ queryKey: ['patients'] })
      toast.success(`สร้างแผน${planTypeLabel[p.type]}ให้คุณ${p.patient.firstName}แล้ว`)
      onCreated?.(p)
      onClose()
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!patient || !dentistId || !inputValid || preview.isError) return
    save.mutate()
  }

  const p = preview.data
  const rows = p ? (showAll ? p.schedule : p.schedule.slice(0, 4)) : []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="สร้างแผนการรักษา"
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button form="plan-form" type="submit" loading={save.isPending}>สร้างแผน</Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={onSubmit} className="grid gap-x-6 gap-y-4 md:grid-cols-2">
        {save.isError && <div className="md:col-span-2"><Alert>{errorMessage(save.error)}</Alert></div>}

        <Field label="คนไข้" required className="md:col-span-2" error={submitted && !patient ? 'กรุณาเลือกคนไข้' : undefined}>
          <PatientPicker value={patient} onChange={setPatient} disabled={!!fixedPatient} invalid={submitted && !patient} />
        </Field>

        <fieldset className="md:col-span-2">
          <legend className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">ประเภทการรักษา<span className="ml-0.5 text-rose-600">*</span></legend>
          <div role="radiogroup" className="grid grid-cols-3 gap-2">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={type === t}
                onClick={() => setType(t)}
                className={cx(
                  'rounded-md border px-2 py-2.5 text-[0.95rem] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98]',
                  type === t
                    ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100'
                    : 'border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600',
                )}
              >
                {planTypeLabel[t]}
              </button>
            ))}
          </div>
        </fieldset>

        <Field label="ทันตแพทย์ผู้รับผิดชอบ" required error={submitted && !dentistId ? 'กรุณาเลือกทันตแพทย์' : undefined}>
          <Select value={dentistId} onChange={(e) => setDentistId(e.target.value ? Number(e.target.value) : '')} aria-invalid={submitted && !dentistId}>
            <option value="">เลือกทันตแพทย์</option>
            {dentists.map((d) => (
              <option key={d.id} value={d.id}>{d.fullName}</option>
            ))}
          </Select>
        </Field>
        <Field label="ชื่อแผน (ถ้ามี)">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น จัดฟันบน-ล่าง" maxLength={200} />
        </Field>

        {/* ── Money ── */}
        <Field label="ราคารวม (บาท)" required error={submitted && !(input.totalPrice > 0) ? 'กรุณากรอกราคารวม' : undefined}>
          <Input inputMode="decimal" value={totalPrice} onChange={(e) => onPriceChange(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="45,000" aria-invalid={submitted && !(input.totalPrice > 0)} className="num" />
        </Field>
        <Field
          label="เงินดาวน์"
          error={pctError}
          hint={downPayment && price > 0 ? `${downPct || 0}% = ${fmtMoney(money(downPayment))} บาท · ชำระในวันเริ่มรักษา` : 'ใส่เป็น % ของราคารวม หรือเป็นบาทก็ได้'}
        >
          {/* % and baht are linked: type either one, the other is calculated */}
          <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
            <div className="relative">
              <Input
                inputMode="decimal"
                value={downPct}
                onChange={(e) => onPctChange(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="0"
                className="num pr-8 text-right"
                aria-label="เงินดาวน์ (%)"
                aria-invalid={!!pctError}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-500">%</span>
            </div>
            <div className="relative">
              <Input
                inputMode="decimal"
                value={downPayment}
                onChange={(e) => onDownBahtChange(e.target.value.replace(/[^\d.,]/g, ''))}
                placeholder="0"
                className="num pr-12 text-right"
                aria-label="เงินดาวน์ (บาท)"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-500">บาท</span>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[0, 10, 15, 20, 30].map((n) => (
              <button
                key={n}
                type="button"
                disabled={!(price > 0)}
                onClick={() => onPctChange(String(n))}
                className={cx(
                  'num rounded-full border px-3 py-0.5 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-95 disabled:opacity-40',
                  downPct === String(n) && downSource === 'pct'
                    ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                {n === 0 ? 'ไม่มีดาวน์' : `${n}%`}
              </button>
            ))}
          </div>
        </Field>

        <Field label="จำนวนงวดผ่อน" required hint="0 = ชำระเต็มจำนวนเป็นเงินดาวน์">
          <div className="flex gap-1.5">
            <Input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))} className="num w-20 shrink-0 text-center" aria-label="จำนวนงวด" />
            <div className="no-scrollbar flex gap-1 overflow-x-auto">
              {COUNT_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCount(String(n))}
                  className={cx(
                    'num shrink-0 rounded-md border px-2.5 text-sm transition-colors',
                    count === String(n) ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100' : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  {n === 0 ? 'ไม่ผ่อน' : n}
                </button>
              ))}
            </div>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="วันเริ่มรักษา" required>
            <DatePicker value={startDate} onChange={setStartDate} closedSundays aria-label="วันเริ่มรักษา" />
          </Field>
          <Field label="ระยะเวลา (เดือน)" required>
            <Input inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value.replace(/\D/g, ''))} className="num" />
          </Field>
        </div>

        {/* ── Live schedule preview ── */}
        <div className="md:col-span-2">
          {preview.isError ? (
            <Alert>{errorMessage(preview.error)}</Alert>
          ) : p && inputValid ? (
            <div className={cx('rounded-lg border border-slate-200 bg-slate-50 p-4 transition-opacity dark:border-slate-800 dark:bg-slate-950/40', preview.isFetching && 'opacity-60')}>
              <div className="num grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="เงินดาวน์" value={fmtMoney(p.downPayment)} />
                <Stat label="ยอดผ่อน" value={fmtMoney(p.financed)} />
                <Stat label={input.installmentCount ? `ต่องวด × ${input.installmentCount}` : 'ต่องวด'} value={input.installmentCount ? fmtMoney(p.perInstallment) : '-'} strong />
                <Stat label="งวดสุดท้าย" value={input.installmentCount ? fmtMoney(p.lastInstallment) : '-'} />
              </div>
              {p.firstDueDate && (
                <p className="num mt-3 text-sm text-slate-600 dark:text-slate-400">
                  ผ่อนทุกเดือน ตั้งแต่ {fmtDate(p.firstDueDate)} ถึง {fmtDate(p.lastDueDate)}
                  {p.lastInstallment !== p.perInstallment && ' · เศษสตางค์รวมไว้ที่งวดสุดท้าย'}
                </p>
              )}
              <table className="num mt-3 w-full text-sm">
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {rows.map((r) => (
                    <tr key={r.seq}>
                      <td className="py-1.5 text-slate-600 dark:text-slate-400">{installmentLabel(r.seq)}</td>
                      <td className="py-1.5 text-slate-600 dark:text-slate-400">{fmtDate(r.dueDate)}</td>
                      <td className="py-1.5 text-right font-medium">{fmtMoney(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {p.schedule.length > 4 && (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
                  {showAll ? 'ย่อตาราง' : `ดูทั้งหมด ${p.schedule.length} รายการ`}
                </button>
              )}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 dark:border-slate-700">
              กรอกราคารวมเพื่อดูตารางผ่อนชำระ
            </p>
          )}
        </div>

        <Field label="หมายเหตุ" className="md:col-span-2">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
        </Field>
      </form>
    </Modal>
  )
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-[0.8rem] text-slate-500">{label}</p>
      <p className={cx('leading-tight', strong ? 'text-lg font-semibold text-brand-700 dark:text-brand-300' : 'font-medium')}>{value}</p>
    </div>
  )
}
