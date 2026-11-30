import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { appointmentStatusLabel, dayjs, fmtMoney, fmtTime, planStatusLabel, planTypeLabel } from '@/lib/format'
import type { Appointment, PatientRef, TreatmentPlan, Visit } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Plus, Trash2 } from 'lucide-react'
import { Alert, Button, Field, Input, Modal, Textarea, cx } from '@/components/ui'
import { Select } from '@/components/Select'
import { toast } from '@/components/toast'
import { useAvailability, useDentists } from '../appointments/shared'
import { SlotFields, slotFrom, slotStart, type Slot } from '../appointments/SlotFields'
import { COMMON_PROCEDURES } from '../treatments/shared'
import { PlanFormModal } from '../treatments/PlanFormModal'
import { CHARGE_PRESETS } from '../billing/ChargeModal'
import { PendingAttachments } from './Attachments'
import { uploadAttachments } from './attachmentFiles'

type ChargeRow = { description: string; amount: string }
const validAmount = (s: string) => /^\d+(\.\d{0,2})?$/.test(s.replace(/,/g, '')) && Number(s.replace(/,/g, '')) > 0

const RECORDABLE = ['PENDING', 'CONFIRMED', 'ARRIVED']

/** Same weekday and time four weeks later — the usual orthodontic adjustment interval. Sundays move to Monday. */
function defaultNext(from: ReturnType<typeof dayjs>) {
  let next = from.add(4, 'week')
  if (next.day() === 0) next = next.add(1, 'day')
  return next
}

/**
 * Record a visit (procedures + notes) and optionally book the next appointment in the same step.
 * If the next slot clashes, the server rejects the whole thing, so the form checks availability first.
 */
export function VisitFormModal({
  open,
  onClose,
  patient,
  planId,
  appointment,
}: {
  open: boolean
  onClose: () => void
  patient: PatientRef | null
  planId?: number
  /** Opened from an appointment: that appointment is linked and marked ARRIVED */
  appointment?: Appointment | null
}) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const { data: dentists = [] } = useDentists()
  const isDentist = user?.role === 'DENTIST'

  const [appointmentId, setAppointmentId] = useState<number | ''>('')
  const [dentistId, setDentistId] = useState<number | ''>('')
  const [procedures, setProcedures] = useState('')
  const [notes, setNotes] = useState('')
  const [bookNext, setBookNext] = useState(true)
  const [slot, setSlot] = useState<Slot>(() => slotFrom(defaultNext(dayjs().hour(10).minute(0))))
  const [submitted, setSubmitted] = useState(false)
  const [planSel, setPlanSel] = useState<number | ''>('')
  const [charges, setCharges] = useState<ChargeRow[]>([])
  const [creatingPlan, setCreatingPlan] = useState(false)
  /** Photos / X-rays to attach once the record is saved */
  const [files, setFiles] = useState<File[]>([])
  const formRef = useRef<HTMLFormElement>(null)
  /** The form scrolls inside the modal: bring the first problem into view so a failed save is never silent */
  const revealProblem = () =>
    // after React has rendered the error / invalid state
    setTimeout(() => formRef.current?.querySelector('[role="alert"], [aria-invalid="true"], .text-rose-600')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)

  // The patient's active plans: the visit is recorded against one of them
  const { data: plans = [], isFetched: plansLoaded } = useQuery({
    queryKey: ['plans', 'patient', patient?.id],
    queryFn: () => api.get<TreatmentPlan[]>('/treatment-plans', { params: { patientId: patient!.id } }).then((r) => r.data),
    enabled: open && !!patient,
  })
  const activePlans = plans.filter((p) => p.status === 'IN_TREATMENT' || p.status === 'RETAINER')
  useEffect(() => {
    if (open) setPlanSel(planId ?? activePlans[0]?.id ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, planId, activePlans.length])

  // The patient's recent and today's appointments that a visit can be recorded against
  const { data: recent = [] } = useQuery({
    queryKey: ['appointments', 'patient', patient?.id],
    queryFn: () => api.get<Appointment[]>('/appointments', { params: { patientId: patient!.id } }).then((r) => r.data),
    enabled: open && !!patient && !appointment,
  })
  const choices = useMemo(() => {
    const from = dayjs().subtract(14, 'day')
    const to = dayjs().endOf('day')
    return recent.filter((a) => !a.visit && RECORDABLE.includes(a.status) && dayjs(a.startAt).isAfter(from) && dayjs(a.startAt).isBefore(to))
  }, [recent])

  useEffect(() => {
    if (!open) return
    const today = choices.find((a) => dayjs(a.startAt).isSame(dayjs(), 'day'))
    const base = appointment ?? today
    setAppointmentId(base?.id ?? '')
    setDentistId(isDentist ? user!.id : (base?.dentistId ?? ''))
    setProcedures('')
    setNotes('')
    setBookNext(true)
    setCharges([])
    setFiles([])
    const anchor = base ? dayjs(base.startAt) : dayjs().hour(10).minute(0)
    setSlot(slotFrom(defaultNext(anchor), base ? dayjs(base.endAt).diff(base.startAt, 'minute') : 30))
    setSubmitted(false)
    // choices changes once loaded; re-run only when the form (re)opens or the list first arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointment, choices.length])

  const effectiveDentist = isDentist ? user!.id : dentistId
  const nextStart = slotStart(slot)
  const availability = useAvailability({
    enabled: open && bookNext && !!patient,
    dentistId: effectiveDentist,
    patientId: patient?.id,
    start: nextStart,
    minutes: slot.duration,
  })

  const save = useMutation({
    mutationFn: () =>
      api
        .post<Visit>('/visits', {
          patientId: patient!.id,
          appointmentId: appointmentId || undefined,
          planId: planSel || undefined,
          dentistId: isDentist ? undefined : dentistId,
          procedures: procedures.trim(),
          notes: notes.trim() || undefined,
          nextAppointment: bookNext
            ? { startAt: nextStart!.toISOString(), endAt: nextStart!.add(slot.duration, 'minute').toISOString(), reason: 'ติดตามการรักษา' }
            : undefined,
          charges: charges.length
            ? charges.map((c) => ({ description: c.description.trim(), amount: Number(c.amount.replace(/,/g, '')) }))
            : undefined,
        })
        .then((r) => r.data),
    onError: (e) => {
      toast.error(errorMessage(e))
      revealProblem()
    },
    onSuccess: async (v) => {
      // The record is saved; attach the chosen files to it. A failed upload doesn't undo the record:
      // the dentist can add the files again from the record itself.
      let uploaded = 0
      if (files.length) {
        try {
          uploaded = (await uploadAttachments(v.id, files)).length
        } catch (e) {
          toast.error(`บันทึกการรักษาแล้ว แต่แนบไฟล์ไม่สำเร็จ: ${errorMessage(e)} — เปิดบันทึกการรักษาเพื่อแนบใหม่`)
        }
      }
      qc.invalidateQueries({ queryKey: ['visits'] })
      qc.invalidateQueries({ queryKey: ['appointments'] })
      qc.invalidateQueries({ queryKey: ['plan'] })
      qc.invalidateQueries({ queryKey: ['billing'] })
      qc.invalidateQueries({ queryKey: ['overdue'] })
      const parts = ['บันทึกการรักษาแล้ว']
      if (v.nextAppointment) parts.push(`นัดครั้งถัดไป ${dayjs(v.nextAppointment.startAt).format('D MMM HH:mm')} น.`)
      if (charges.length) parts.push(`ค่าใช้จ่าย ${fmtMoney(chargeTotal)} บาท`)
      if (uploaded) parts.push(`แนบไฟล์ ${uploaded} ไฟล์`)
      toast.success(parts.join(' · '))
      onClose()
    },
  })

  /** Chips toggle: a second click removes the procedure from the text */
  const toggleProcedure = (p: string) =>
    setProcedures((cur) => {
      const parts = cur.split(/,\s*/).map((s) => s.trim()).filter(Boolean)
      return (parts.includes(p) ? parts.filter((x) => x !== p) : [...parts, p]).join(', ')
    })

  const chargeTotal = charges.reduce((sum, c) => sum + (validAmount(c.amount) ? Math.round(Number(c.amount.replace(/,/g, '')) * 100) : 0), 0) / 100
  const chargesInvalid = charges.some((c) => !c.description.trim() || !validAmount(c.amount))
  const updateCharge = (i: number, patch: Partial<ChargeRow>) => setCharges((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!procedures.trim() || !effectiveDentist || chargesInvalid) return revealProblem()
    if (bookNext && (!availability.ready || availability.dentist.length)) return revealProblem()
    save.mutate()
  }

  return (
    <Modal
      open={open}
      // while the nested plan form is open, Esc / backdrop belong to it
      onClose={creatingPlan ? () => {} : onClose}
      title={`บันทึกการรักษา${patient ? ` · คุณ${patient.firstName}` : ''}`}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button form="visit-form" type="submit" loading={save.isPending} disabled={bookNext && availability.dentist.length > 0}>
            บันทึกการรักษา
          </Button>
        </>
      }
    >
      <form ref={formRef} id="visit-form" onSubmit={onSubmit} className="space-y-4">
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="นัดหมายที่มาวันนี้">
            {appointment ? (
              <p className="num flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 dark:border-slate-800 dark:bg-slate-950/40">
                {dayjs(appointment.startAt).format('D MMM')} {fmtTime(appointment.startAt)}–{fmtTime(appointment.endAt)} น.
              </p>
            ) : (
              <Select value={appointmentId} onChange={(e) => setAppointmentId(e.target.value ? Number(e.target.value) : '')} aria-label="นัดหมายที่มา">
                <option value="">ไม่ผูกกับนัด (walk-in)</option>
                {choices.map((a) => (
                  <option key={a.id} value={a.id}>
                    {dayjs(a.startAt).format('D MMM')} {fmtTime(a.startAt)} น. · {appointmentStatusLabel[a.status]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {!isDentist && (
            <Field label="ทันตแพทย์ผู้รักษา" required error={submitted && !dentistId ? 'กรุณาเลือกทันตแพทย์' : undefined}>
              <Select value={dentistId} onChange={(e) => setDentistId(e.target.value ? Number(e.target.value) : '')} aria-invalid={submitted && !dentistId}>
                <option value="">เลือกทันตแพทย์</option>
                {dentists.map((d) => (
                  <option key={d.id} value={d.id}>{d.fullName}</option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        {/* Treatment plan this visit belongs to */}
        <Field label="แผนการรักษา">
          {planId ? (
            <p className="flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 dark:border-slate-800 dark:bg-slate-950/40">
              {(() => {
                const p = plans.find((x) => x.id === planId)
                return p ? `${planTypeLabel[p.type]}${p.title ? ` · ${p.title}` : ''}` : 'แผนนี้'
              })()}
            </p>
          ) : activePlans.length ? (
            <Select value={planSel} onChange={(e) => setPlanSel(e.target.value ? Number(e.target.value) : '')} aria-label="แผนการรักษา">
              {activePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {planTypeLabel[p.type]}
                  {p.title ? ` · ${p.title}` : ''} ({planStatusLabel[p.status]})
                </option>
              ))}
            </Select>
          ) : (
            plansLoaded && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-slate-300 px-3 py-2 dark:border-slate-700">
                <span className="text-sm text-slate-500">คนไข้ยังไม่มีแผนการรักษา (บันทึกเป็นการรักษาทั่วไปได้)</span>
                <Button type="button" variant="secondary" className="h-8 px-2.5 text-sm" onClick={() => setCreatingPlan(true)}>
                  <Plus className="size-4" /> สร้างแผนการรักษา
                </Button>
              </div>
            )
          )}
        </Field>

        <Field label="หัตถการที่ทำ" required error={submitted && !procedures.trim() ? 'กรุณาระบุหัตถการ' : undefined}>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {COMMON_PROCEDURES.map((p) => {
              const on = procedures.split(/,\s*/).map((s) => s.trim()).includes(p)
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleProcedure(p)}
                  className={cx(
                    'rounded-full border px-3 py-1 text-sm transition-[background-color,border-color,color,transform] duration-150 active:scale-95',
                    on
                      ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100'
                      : 'border-slate-300 text-slate-600 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  {on ? '✓ ' : '+ '}
                  {p}
                </button>
              )
            })}
          </div>
          <Textarea rows={2} value={procedures} onChange={(e) => setProcedures(e.target.value)} placeholder="เช่น ปรับลวด, เปลี่ยนยางสีฟ้า" aria-invalid={submitted && !procedures.trim()} maxLength={2000} />
        </Field>

        <Field label="หมายเหตุทันตแพทย์">
          <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ความคืบหน้า สิ่งที่ต้องติดตาม คำแนะนำคนไข้" maxLength={4000} />
        </Field>

        <PendingAttachments files={files} onChange={setFiles} />

        {/* Extra charges billed at this visit */}
        <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">ค่าใช้จ่ายเพิ่มเติม</p>
            {charges.length > 0 && <p className="num text-sm text-slate-500">รวม {fmtMoney(chargeTotal)} บาท</p>}
          </div>
          <p className="text-sm text-slate-500">นอกเหนือจากค่างวดของแผน เช่น ถอนฟัน ขูดหินปูน — จะเข้ายอดค้างชำระของคนไข้</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {CHARGE_PRESETS.map((p) => (
              <button
                key={p.description}
                type="button"
                onClick={() => setCharges((cs) => [...cs, { description: p.description, amount: String(p.amount) }])}
                className="rounded-full border border-slate-300 px-3 py-1 text-sm text-slate-600 transition-[background-color,transform] duration-150 hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                + {p.description}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCharges((cs) => [...cs, { description: '', amount: '' }])}
              className="rounded-full border border-dashed border-slate-400 px-3 py-1 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              + รายการอื่น
            </button>
          </div>
          {charges.length > 0 && (
            <ul className="mt-3 space-y-2">
              {charges.map((c, i) => (
                <li key={i} className="grid animate-row-in grid-cols-[minmax(0,1fr)_7.5rem_auto] items-start gap-2">
                  <Input
                    value={c.description}
                    onChange={(e) => updateCharge(i, { description: e.target.value })}
                    placeholder="รายการ"
                    maxLength={200}
                    aria-label="รายการค่าใช้จ่าย"
                    aria-invalid={submitted && !c.description.trim()}
                  />
                  <Input
                    value={c.amount}
                    onChange={(e) => updateCharge(i, { amount: e.target.value.replace(/[^\d.,]/g, '') })}
                    inputMode="decimal"
                    placeholder="บาท"
                    className="num text-right"
                    aria-label="จำนวนเงิน"
                    aria-invalid={submitted && !validAmount(c.amount)}
                  />
                  <button
                    type="button"
                    onClick={() => setCharges((cs) => cs.filter((_, j) => j !== i))}
                    className="grid size-10 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                    aria-label="ลบรายการ"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {submitted && chargesInvalid && <p className="mt-2 text-sm text-rose-600">กรุณากรอกรายการและจำนวนเงินให้ครบ</p>}
        </div>

        {/* Next appointment, booked together with the visit */}
        <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={bookNext} onChange={(e) => setBookNext(e.target.checked)} className="size-4 accent-brand-600" />
            <span className="font-medium">นัดครั้งถัดไป</span>
            <span className="text-sm text-slate-500">(ค่าเริ่มต้น: อีก 4 สัปดาห์ เวลาเดิม)</span>
          </label>
          {bookNext && (
            <div className="mt-4 animate-fade-in space-y-4">
              <SlotFields slot={slot} onChange={setSlot} availability={availability} label="เวลานัดครั้งถัดไป" dentistId={effectiveDentist} />
            </div>
          )}
        </div>
      </form>
      <PlanFormModal
        open={creatingPlan}
        onClose={() => setCreatingPlan(false)}
        patient={patient ?? undefined}
        onCreated={(p) => {
          qc.invalidateQueries({ queryKey: ['plans'] })
          setPlanSel(p.id)
          setCreatingPlan(false)
        }}
      />
    </Modal>
  )
}
