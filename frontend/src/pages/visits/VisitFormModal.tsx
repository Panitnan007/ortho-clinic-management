import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { appointmentStatusLabel, dayjs, fmtTime } from '@/lib/format'
import type { Appointment, PatientRef, Visit } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Button, Field, Modal, Textarea, cx } from '@/components/ui'
import { Select } from '@/components/Select'
import { toast } from '@/components/toast'
import { useAvailability, useDentists } from '../appointments/shared'
import { SlotFields, slotFrom, slotStart, type Slot } from '../appointments/SlotFields'
import { COMMON_PROCEDURES } from '../treatments/shared'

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

  // The patient's recent and today's appointments that a visit can be recorded against
  const { data: recent = [] } = useQuery({
    queryKey: ['appointments', 'patient', patient?.id],
    queryFn: () => api.get<Appointment[]>('/appointments', { params: { patientId: patient!.id } }).then((r) => r.data),
    enabled: open && !!patient && !appointment,
  })
  const choices = useMemo(() => {
    const from = dayjs().subtract(14, 'day')
    const to = dayjs().endOf('day')
    return recent.filter((a) => RECORDABLE.includes(a.status) && dayjs(a.startAt).isAfter(from) && dayjs(a.startAt).isBefore(to))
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
          planId,
          dentistId: isDentist ? undefined : dentistId,
          procedures: procedures.trim(),
          notes: notes.trim() || undefined,
          nextAppointment: bookNext
            ? { startAt: nextStart!.toISOString(), endAt: nextStart!.add(slot.duration, 'minute').toISOString(), reason: 'ติดตามการรักษา' }
            : undefined,
        })
        .then((r) => r.data),
    onSuccess: (v) => {
      qc.invalidateQueries({ queryKey: ['visits'] })
      qc.invalidateQueries({ queryKey: ['appointments'] })
      qc.invalidateQueries({ queryKey: ['plan'] })
      toast.success(
        v.nextAppointment
          ? `บันทึกการรักษาแล้ว · นัดครั้งถัดไป ${dayjs(v.nextAppointment.startAt).format('D MMM HH:mm')} น.`
          : 'บันทึกการรักษาแล้ว',
      )
      onClose()
    },
  })

  /** Chips toggle: a second click removes the procedure from the text */
  const toggleProcedure = (p: string) =>
    setProcedures((cur) => {
      const parts = cur.split(/,\s*/).map((s) => s.trim()).filter(Boolean)
      return (parts.includes(p) ? parts.filter((x) => x !== p) : [...parts, p]).join(', ')
    })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!procedures.trim() || !effectiveDentist) return
    if (bookNext && (!availability.ready || availability.dentist.length)) return
    save.mutate()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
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
      <form id="visit-form" onSubmit={onSubmit} className="space-y-4">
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

        {/* Next appointment, booked together with the visit */}
        <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={bookNext} onChange={(e) => setBookNext(e.target.checked)} className="size-4 accent-brand-600" />
            <span className="font-medium">นัดครั้งถัดไป</span>
            <span className="text-sm text-slate-500">(ค่าเริ่มต้น: อีก 4 สัปดาห์ เวลาเดิม)</span>
          </label>
          {bookNext && (
            <div className="mt-4 animate-fade-in space-y-4">
              <SlotFields slot={slot} onChange={setSlot} availability={availability} label="เวลานัดครั้งถัดไป" />
            </div>
          )}
        </div>
      </form>
    </Modal>
  )
}
