import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { dayjs, fmtTime } from '@/lib/format'
import type { Appointment, ConflictResult, PatientRef } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { PatientPicker } from '@/components/PatientPicker'
import { toast } from '@/components/toast'
import { DURATIONS, TIME_SLOTS, useDentists } from './shared'

export interface AppointmentDraft {
  start?: Date
  end?: Date
  dentistId?: number
  patient?: PatientRef
}

/**
 * Create a new appointment, or reschedule an existing one (`appointment` given).
 * The slot is checked against the server as the user picks it, so a clash shows up before pressing save.
 */
export function AppointmentFormModal({
  open,
  onClose,
  draft,
  appointment,
}: {
  open: boolean
  onClose: () => void
  draft?: AppointmentDraft
  appointment?: Appointment | null
}) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const { data: dentists = [] } = useDentists()
  const isReschedule = !!appointment

  const [patient, setPatient] = useState<PatientRef | null>(null)
  const [dentistId, setDentistId] = useState<number | ''>('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [duration, setDuration] = useState(30)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(false)

  // Reset the form each time it opens
  useEffect(() => {
    if (!open) return
    const start = appointment ? dayjs(appointment.startAt) : draft?.start ? dayjs(draft.start) : dayjs().add(1, 'day').hour(9).minute(0)
    const end = appointment ? dayjs(appointment.endAt) : draft?.end ? dayjs(draft.end) : start.add(30, 'minute')
    setPatient(appointment?.patient ?? draft?.patient ?? null)
    setDentistId(appointment?.dentistId ?? draft?.dentistId ?? (user?.role === 'DENTIST' ? user.id : ''))
    setDate(start.format('YYYY-MM-DD'))
    setTime(start.format('HH:mm'))
    setDuration(Math.max(15, end.diff(start, 'minute')))
    setReason(appointment?.reason ?? '')
    setNote(appointment?.note ?? '')
    setSubmitted(false)
  }, [open, appointment, draft, user])

  const startAt = useMemo(() => (date && time ? dayjs(`${date}T${time}`) : null), [date, time])
  const endAt = startAt?.add(duration, 'minute') ?? null
  const inPast = !!startAt && startAt.isBefore(dayjs())
  const ready = !!patient && !!dentistId && !!startAt && !inPast

  const conflicts = useQuery({
    queryKey: ['appointments', 'conflicts', dentistId, patient?.id, startAt?.toISOString(), duration, appointment?.id],
    queryFn: () =>
      api
        .get<ConflictResult>('/appointments/conflicts', {
          params: {
            dentistId,
            patientId: patient?.id,
            startAt: startAt!.toISOString(),
            endAt: endAt!.toISOString(),
            excludeId: appointment?.id,
          },
        })
        .then((r) => r.data),
    enabled: open && ready,
    staleTime: 0,
  })
  const dentistClash = conflicts.data?.dentist ?? []
  const patientClash = conflicts.data?.patient ?? []

  const save = useMutation({
    mutationFn: () => {
      const times = { startAt: startAt!.toISOString(), endAt: endAt!.toISOString() }
      return isReschedule
        ? api.patch<Appointment>(`/appointments/${appointment!.id}/reschedule`, { ...times, dentistId }).then((r) => r.data)
        : api
            .post<Appointment>('/appointments', { ...times, patientId: patient!.id, dentistId, reason: reason || undefined, note: note || undefined })
            .then((r) => r.data)
    },
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ['appointments'] })
      toast.success(`${isReschedule ? 'เลื่อนนัด' : 'สร้างนัด'}คุณ${a.patient.firstName} ${dayjs(a.startAt).format('D MMM HH:mm')} น. เรียบร้อย`)
      onClose()
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!ready || dentistClash.length) return
    save.mutate()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isReschedule ? 'เลื่อนนัดหมาย' : 'นัดหมายใหม่'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button form="appointment-form" type="submit" loading={save.isPending} disabled={dentistClash.length > 0}>
            {isReschedule ? 'ยืนยันเวลาใหม่' : 'บันทึกนัดหมาย'}
          </Button>
        </>
      }
    >
      <form id="appointment-form" onSubmit={onSubmit} className="space-y-4">
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}

        <Field label="คนไข้" required error={submitted && !patient ? 'กรุณาเลือกคนไข้' : undefined}>
          <PatientPicker value={patient} onChange={setPatient} disabled={isReschedule} invalid={submitted && !patient} />
        </Field>

        <Field label="ทันตแพทย์" required error={submitted && !dentistId ? 'กรุณาเลือกทันตแพทย์' : undefined}>
          <Select value={dentistId} onChange={(e) => setDentistId(e.target.value ? Number(e.target.value) : '')} aria-invalid={submitted && !dentistId}>
            <option value="">เลือกทันตแพทย์</option>
            {dentists.map((d) => (
              <option key={d.id} value={d.id}>{d.fullName}</option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
          <Field label="วันที่" required className="col-span-2 sm:col-span-1" error={inPast ? 'ไม่สามารถนัดย้อนหลังได้' : undefined}>
            <Input type="date" value={date} min={dayjs().format('YYYY-MM-DD')} onChange={(e) => setDate(e.target.value)} required aria-invalid={inPast} />
          </Field>
          <Field label="เวลา" required>
            <Select value={time} onChange={(e) => setTime(e.target.value)}>
              {!TIME_SLOTS.includes(time) && <option value={time}>{time}</option>}
              {TIME_SLOTS.map((t) => (
                <option key={t} value={t}>{t} น.</option>
              ))}
            </Select>
          </Field>
          <Field label="ระยะเวลา">
            <Select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {!DURATIONS.includes(duration) && <option value={duration}>{duration} นาที</option>}
              {DURATIONS.map((d) => (
                <option key={d} value={d}>{d < 60 ? `${d} นาที` : `${d / 60} ชม.`}</option>
              ))}
            </Select>
          </Field>
        </div>

        {/* Live availability */}
        {ready && !conflicts.isLoading && (
          <div className="animate-fade-in">
            {dentistClash.length > 0 ? (
              <Alert>
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="size-4" /> เวลานี้ทันตแพทย์ไม่ว่าง
                </p>
                <ul className="mt-1 space-y-0.5">
                  {dentistClash.map((c) => (
                    <li key={c.id} className="num">
                      {fmtTime(c.startAt)}–{fmtTime(c.endAt)} น. คุณ{c.patient.firstName} {c.patient.lastName}
                    </li>
                  ))}
                </ul>
              </Alert>
            ) : patientClash.length > 0 ? (
              <Alert tone="amber">
                <p className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="size-4" /> คนไข้มีนัดอื่นในเวลานี้
                </p>
                {patientClash.map((c) => (
                  <p key={c.id} className="num">
                    {fmtTime(c.startAt)}–{fmtTime(c.endAt)} น. กับ{c.dentist.fullName}
                  </p>
                ))}
              </Alert>
            ) : (
              <p className="num flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-4" /> ว่าง · {startAt!.format('ddd D MMM')} {startAt!.format('HH:mm')}–{endAt!.format('HH:mm')} น.
              </p>
            )}
          </div>
        )}

        {!isReschedule && (
          <>
            <Field label="เหตุผลการนัด">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ปรับลวดประจำเดือน, ติดเครื่องมือ" maxLength={200} />
            </Field>
            <Field label="หมายเหตุ">
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
            </Field>
          </>
        )}
        {isReschedule && <p className="text-sm text-slate-500">เมื่อเลื่อนนัด สถานะจะกลับเป็น “รอยืนยัน” เพื่อให้คนไข้ยืนยันเวลาใหม่</p>}
      </form>
    </Modal>
  )
}
