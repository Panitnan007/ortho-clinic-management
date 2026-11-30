import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { dayjs, fmtTime } from '@/lib/format'
import { Alert, Field } from '@/components/ui'
import { Select } from '@/components/Select'
import { DatePicker } from '@/components/DatePicker'
import { CLINIC_HOURS, TIME_SLOTS, endTimeOptions, fmtDuration, toMinutes, useAvailability, useDentists } from './shared'
import { SlotPlanner } from './SlotPlanner'

/** A bookable slot as the form edits it: calendar date, start "HH:mm", length in minutes. */
export interface Slot {
  date: string
  time: string
  duration: number
}

export const slotStart = (s: Slot) => (s.date && s.time ? dayjs(`${s.date}T${s.time}`) : null)

export function slotFrom(start: ReturnType<typeof dayjs>, minutes = 30): Slot {
  return { date: start.format('YYYY-MM-DD'), time: start.format('HH:mm'), duration: Math.max(15, minutes) }
}

/**
 * Date + start–end time + live availability. Used by the appointment form and by the
 * "next appointment" part of the visit form, so both book slots the same way.
 * Returns nothing to submit by itself; the caller reads `availability.dentist.length` to block saving.
 */
export function SlotFields({
  slot,
  onChange,
  availability,
  label = 'เวลานัด',
  dentistId,
  excludeId,
}: {
  slot: Slot
  onChange: (s: Slot) => void
  availability: ReturnType<typeof useAvailability>
  label?: string
  /** When known, a planner shows the dentist's free times for the week */
  dentistId?: number | ''
  excludeId?: number
}) {
  const { data: dentists = [] } = useDentists()
  const start = slotStart(slot)
  const end = start?.add(slot.duration, 'minute')
  const inPast = !!start && start.isBefore(dayjs())
  const sunday = !!slot.date && dayjs(slot.date).day() === 0
  const dateError = inPast ? 'ไม่สามารถนัดย้อนหลังได้' : sunday ? 'คลินิกปิดทำการวันอาทิตย์ กรุณาเลือกวันอื่น' : undefined
  const { ready, loading, dentist: dentistClash, patient: patientClash } = availability

  return (
    <>
      <Field label="วันที่" required error={dateError}>
        <DatePicker value={slot.date} min={dayjs().format('YYYY-MM-DD')} onChange={(date) => onChange({ ...slot, date })} format="dddd D MMMM BBBB" closedSundays aria-label="วันที่นัด" aria-invalid={!!dateError} />
      </Field>

      {dentistId ? (
        <SlotPlanner
          dentistId={dentistId}
          dentistName={dentists.find((d) => d.id === dentistId)?.fullName}
          date={slot.date}
          time={slot.time}
          duration={slot.duration}
          excludeId={excludeId}
          onPick={(date, time) => onChange({ ...slot, date, time, duration: Math.min(slot.duration, toMinutes(CLINIC_HOURS.end) - toMinutes(time)) })}
        />
      ) : (
        <p className="text-sm text-slate-500">เลือกทันตแพทย์เพื่อดูเวลาว่าง</p>
      )}

      {/* Start – end, so the booked range reads at a glance */}
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
          {label}
          <span className="ml-0.5 text-rose-600">*</span>
        </legend>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <Select
            aria-label="เวลาเริ่ม"
            value={slot.time}
            onChange={(e) => {
              // keep the same length when moving the start, but never past closing time
              const s = toMinutes(e.target.value)
              onChange({ ...slot, time: e.target.value, duration: Math.min(slot.duration, toMinutes(CLINIC_HOURS.end) - s) })
            }}
          >
            {!TIME_SLOTS.includes(slot.time) && <option value={slot.time}>{slot.time} น.</option>}
            {TIME_SLOTS.map((t) => (
              <option key={t} value={t}>{t} น.</option>
            ))}
          </Select>
          <span className="text-slate-400" aria-hidden>–</span>
          <Select aria-label="เวลาสิ้นสุด" value={slot.duration} onChange={(e) => onChange({ ...slot, duration: Number(e.target.value) })}>
            {endTimeOptions(slot.time, slot.duration).map((o) => (
              <option key={o.minutes} value={o.minutes}>{o.label}</option>
            ))}
          </Select>
        </div>
        <p className="num mt-1 text-sm text-slate-500">
          {slot.time}–{end?.format('HH:mm')} น. · รวม {fmtDuration(slot.duration)}
        </p>
      </fieldset>

      {ready && !loading && (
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
              <CheckCircle2 className="size-4" /> ว่าง · {start!.format('ddd D MMM')} {slot.time}–{end!.format('HH:mm')} น.
            </p>
          )}
        </div>
      )}
    </>
  )
}
