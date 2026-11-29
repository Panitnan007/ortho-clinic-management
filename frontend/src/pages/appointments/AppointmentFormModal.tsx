import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { dayjs } from '@/lib/format'
import type { Appointment, PatientRef } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Button, Field, Input, Modal, Textarea } from '@/components/ui'
import { Select } from '@/components/Select'
import { PatientPicker } from '@/components/PatientPicker'
import { toast } from '@/components/toast'
import { useAvailability, useDentists } from './shared'
import { SlotFields, slotFrom, slotStart, type Slot } from './SlotFields'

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
  const [slot, setSlot] = useState<Slot>(() => slotFrom(dayjs().add(1, 'day').hour(9).minute(0)))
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
    setSlot(slotFrom(start, end.diff(start, 'minute')))
    setReason(appointment?.reason ?? '')
    setNote(appointment?.note ?? '')
    setSubmitted(false)
  }, [open, appointment, draft, user])

  const startAt = slotStart(slot)
  const availability = useAvailability({
    enabled: open && !!patient,
    dentistId,
    patientId: patient?.id,
    start: startAt,
    minutes: slot.duration,
    excludeId: appointment?.id,
  })
  const ready = !!patient && availability.ready

  const save = useMutation({
    mutationFn: () => {
      const times = { startAt: startAt!.toISOString(), endAt: startAt!.add(slot.duration, 'minute').toISOString() }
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
    if (!ready || availability.dentist.length) return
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
          <Button form="appointment-form" type="submit" loading={save.isPending} disabled={availability.dentist.length > 0}>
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

        <SlotFields slot={slot} onChange={setSlot} availability={availability} dentistId={dentistId} excludeId={appointment?.id} />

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
