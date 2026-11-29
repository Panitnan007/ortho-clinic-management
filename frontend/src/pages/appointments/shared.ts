import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { dayjs } from '@/lib/format'
import type { AppointmentStatus, ConflictResult, Dentist } from '@/lib/types'

export const statusTone: Record<AppointmentStatus, 'amber' | 'blue' | 'green' | 'red' | 'gray'> = {
  PENDING: 'amber',
  CONFIRMED: 'blue',
  ARRIVED: 'green',
  NO_SHOW: 'red',
  CANCELLED: 'gray',
}

/** Calendar event colours per status (background / left accent / text), light and dark. */
export const statusEventClass: Record<AppointmentStatus, string> = {
  PENDING: 'border-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100',
  CONFIRMED: 'border-brand-600 bg-brand-50 text-brand-900 dark:border-brand-400 dark:bg-brand-900/50 dark:text-brand-100',
  ARRIVED: 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-100',
  NO_SHOW: 'border-rose-600 bg-rose-50 text-rose-950 dark:bg-rose-950/60 dark:text-rose-100',
  CANCELLED: 'border-slate-400 bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400',
}

export function useDentists() {
  return useQuery({
    queryKey: ['dentists'],
    queryFn: () => api.get<Dentist[]>('/users/dentists').then((r) => r.data),
    staleTime: 5 * 60_000,
  })
}


/** 08:00 … 19:45 in 15-minute steps — a select is easier than a time picker on phones */
export const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => {
  const m = 8 * 60 + i * 15
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})

export const CLINIC_HOURS = { start: '08:00', end: '20:00' }

export const toMinutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))
const toHm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/**
 * End-time choices for a start time: every 15 minutes up to 4 hours (the API limit) or closing time.
 * Each option's value is the duration in minutes; the label is the clock time (short enough for a phone).
 * `current` is kept even if off-grid (e.g. an appointment booked by dragging on the calendar).
 */
export function endTimeOptions(start: string, current?: number) {
  const s = toMinutes(start)
  const last = Math.min(s + 240, toMinutes(CLINIC_HOURS.end))
  const durations = new Set<number>()
  for (let m = s + 15; m <= last; m += 15) durations.add(m - s)
  if (current && current > 0) durations.add(current)
  return [...durations]
    .sort((a, b) => a - b)
    .map((d) => ({
      minutes: d,
      label: `${toHm(s + d)} น.`,
    }))
}

/** 30 → "30 นาที", 90 → "1 ชม. 30 นาที" */
export const fmtDuration = (d: number) => (d < 60 ? `${d} นาที` : d % 60 ? `${Math.floor(d / 60)} ชม. ${d % 60} นาที` : `${d / 60} ชม.`)

/**
 * Live availability for a slot (dentist clash blocks saving; patient clash warns).
 * Shared by the appointment form and the "next appointment" part of the visit form.
 */
export function useAvailability(args: {
  enabled: boolean
  dentistId?: number | ''
  patientId?: number
  start: ReturnType<typeof dayjs> | null
  minutes: number
  excludeId?: number
}) {
  const { enabled, dentistId, patientId, start, minutes, excludeId } = args
  const ready = enabled && !!dentistId && !!start && !start.isBefore(dayjs())
  const q = useQuery({
    queryKey: ['appointments', 'conflicts', dentistId, patientId, start?.toISOString(), minutes, excludeId],
    queryFn: () =>
      api
        .get<ConflictResult>('/appointments/conflicts', {
          params: { dentistId, patientId, startAt: start!.toISOString(), endAt: start!.add(minutes, 'minute').toISOString(), excludeId },
        })
        .then((r) => r.data),
    enabled: ready,
    staleTime: 0,
  })
  return { ready, loading: q.isLoading, dentist: q.data?.dentist ?? [], patient: q.data?.patient ?? [] }
}
