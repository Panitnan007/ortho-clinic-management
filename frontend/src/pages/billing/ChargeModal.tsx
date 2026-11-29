import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { dayjs, fmtMoney, planTypeLabel } from '@/lib/format'
import type { PatientBilling } from '@/lib/types'
import { Alert, Button, Field, Input, Modal, cx } from '@/components/ui'
import { Select } from '@/components/Select'
import { DatePicker } from '@/components/DatePicker'
import { toast } from '@/components/toast'

/** Common extras outside a plan, with a typical price to start from */
export const CHARGE_PRESETS = [
  { description: 'ถอนฟัน', amount: 800 },
  { description: 'ขูดหินปูน', amount: 1000 },
  { description: 'อุดฟัน', amount: 900 },
  { description: 'เอกซเรย์พาโนรามิก', amount: 800 },
  { description: 'รีเทนเนอร์ใส (ชิ้นละ)', amount: 3000 },
  { description: 'เปลี่ยนแบร็กเก็ตที่หลุด', amount: 300 },
]

/** Add an extra charge (extraction, scaling, …). It joins the patient's outstanding balance. */
export function ChargeModal({ open, onClose, billing }: { open: boolean; onClose: () => void; billing: PatientBilling }) {
  const qc = useQueryClient()
  const activePlans = billing.plans.filter((p) => p.status === 'IN_TREATMENT' || p.status === 'RETAINER')
  const [description, setDescription] = useState('')
  const [amountText, setAmountText] = useState('')
  const [chargeDate, setChargeDate] = useState('')
  const [planId, setPlanId] = useState<number | ''>('')
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!open) return
    setDescription('')
    setAmountText('')
    setChargeDate(dayjs().format('YYYY-MM-DD'))
    setPlanId(activePlans[0]?.id ?? '')
    setSubmitted(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const amount = Number(amountText.replace(/,/g, ''))
  const amountError = !amountText ? 'กรุณากรอกจำนวนเงิน' : !(amount > 0) || !/^\d+(\.\d{0,2})?$/.test(amountText.replace(/,/g, '')) ? 'จำนวนเงินไม่ถูกต้อง' : undefined
  const descError = description.trim() ? undefined : 'กรุณาระบุรายการ'

  const save = useMutation({
    mutationFn: () => api.post('/charges', { patientId: billing.patient.id, planId: planId || undefined, description: description.trim(), amount, chargeDate }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['billing'] })
      qc.invalidateQueries({ queryKey: ['overdue'] })
      toast.success(`เพิ่มรายการ “${description.trim()}” ${fmtMoney(amount)} บาท`)
      onClose()
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!amountError && !descError) save.mutate()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`เพิ่มค่าใช้จ่าย · คุณ${billing.patient.firstName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button form="charge-form" type="submit" loading={save.isPending}>เพิ่มรายการ</Button>
        </>
      }
    >
      <form id="charge-form" onSubmit={onSubmit} className="space-y-4">
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <Field label="รายการ" required error={submitted ? descError : undefined}>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {CHARGE_PRESETS.map((p) => (
              <button
                key={p.description}
                type="button"
                onClick={() => {
                  setDescription(p.description)
                  setAmountText(String(p.amount))
                }}
                className={cx(
                  'rounded-full border px-3 py-1 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-95',
                  description === p.description
                    ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                {p.description}
              </button>
            ))}
          </div>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder="เช่น ถอนฟันกรามน้อยบนซ้าย" aria-invalid={submitted && !!descError} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="จำนวนเงิน (บาท)" required error={submitted ? amountError : undefined}>
            <Input inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,]/g, ''))} className="num" aria-invalid={submitted && !!amountError} />
          </Field>
          <Field label="วันที่" required>
            <DatePicker value={chargeDate} onChange={setChargeDate} aria-label="วันที่ค่าใช้จ่าย" />
          </Field>
        </div>
        {activePlans.length > 0 && (
          <Field label="ผูกกับแผนการรักษา">
            <Select value={planId} onChange={(e) => setPlanId(e.target.value ? Number(e.target.value) : '')} aria-label="แผนการรักษา">
              <option value="">ไม่ผูกกับแผน</option>
              {activePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {planTypeLabel[p.type]}
                  {p.title ? ` · ${p.title}` : ''}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </form>
    </Modal>
  )
}
