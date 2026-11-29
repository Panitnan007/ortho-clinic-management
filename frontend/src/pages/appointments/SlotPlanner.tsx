import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { dayjs } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { cx } from '@/components/ui'
import { startOfWeek } from './DayAgenda'
import { toMinutes } from './shared'

type Dayjs = ReturnType<typeof dayjs>

/** Bookable hours shown in the planner, in 30-minute steps */
const DAY_START = '09:00'
const DAY_END = '19:00'
const STEP = 30
const PERIODS = [
  { label: 'เช้า', from: 9 * 60, to: 12 * 60 },
  { label: 'บ่าย', from: 12 * 60, to: 17 * 60 },
  { label: 'เย็น', from: 17 * 60, to: 19 * 60 },
]
/** Only these block a dentist (same rule as the database's overlap constraint) */
const BLOCKING = ['PENDING', 'CONFIRMED', 'ARRIVED']

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

interface Busy {
  from: number
  to: number
  who: string
}

/** Start times (minutes from midnight) on `day` where `duration` fits between the dentist's bookings */
function freeStarts(day: Dayjs, busy: Busy[], duration: number, now: Dayjs): { start: number; free: boolean; who?: string }[] {
  const out: { start: number; free: boolean; who?: string }[] = []
  const nowMin = day.isSame(now, 'day') ? now.hour() * 60 + now.minute() : day.isBefore(now, 'day') ? Infinity : -1
  for (let s = toMinutes(DAY_START); s + duration <= toMinutes(DAY_END); s += STEP) {
    if (s < nowMin) continue // already past
    const clash = busy.find((b) => s < b.to && s + duration > b.from) // half-open overlap
    out.push({ start: s, free: !clash, who: clash?.who })
  }
  return out
}

/**
 * "When is this dentist free?" — a week strip with free-slot counts, and the chosen day's start times
 * as buttons (busy ones crossed out). Tapping a time fills the form; the server still re-checks on save.
 */
export function SlotPlanner({
  dentistId,
  dentistName,
  date,
  time,
  duration,
  excludeId,
  onPick,
}: {
  dentistId: number
  dentistName?: string
  date: string
  time: string
  duration: number
  /** The appointment being rescheduled doesn't block itself */
  excludeId?: number
  onPick: (date: string, time: string) => void
}) {
  const day = dayjs(date)
  const weekStart = startOfWeek(day)
  const now = dayjs()

  const { data = [], isLoading } = useQuery({
    queryKey: ['appointments', weekStart.toISOString(), dentistId, 'planner'],
    queryFn: () =>
      api
        .get<Appointment[]>('/appointments', { params: { from: weekStart.toISOString(), to: weekStart.add(7, 'day').toISOString(), dentistId } })
        .then((r) => r.data),
    placeholderData: (prev) => prev,
  })

  // Busy ranges per calendar day
  const busyByDay = useMemo(() => {
    const m = new Map<string, Busy[]>()
    for (const a of data) {
      if (!BLOCKING.includes(a.status) || a.id === excludeId) continue
      const s = dayjs(a.startAt)
      const k = s.format('YYYY-MM-DD')
      m.set(k, [...(m.get(k) ?? []), { from: s.hour() * 60 + s.minute(), to: s.hour() * 60 + s.minute() + dayjs(a.endAt).diff(s, 'minute'), who: a.patient.firstName }])
    }
    return m
  }, [data, excludeId])

  const days = Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'))
  const slots = freeStarts(day, busyByDay.get(date) ?? [], duration, now)
  const selected = toMinutes(time)

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          เวลาว่าง{dentistName ? `ของ${dentistName}` : ''} <span className="font-normal text-slate-500">(นัด {duration} นาที)</span>
        </p>
        <div className="flex">
          <button type="button" aria-label="สัปดาห์ก่อน" onClick={() => onPick(day.subtract(7, 'day').format('YYYY-MM-DD'), time)} className="grid size-7 place-items-center rounded text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800">
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" aria-label="สัปดาห์ถัดไป" onClick={() => onPick(day.add(7, 'day').format('YYYY-MM-DD'), time)} className="grid size-7 place-items-center rounded text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {/* Week: free slots per day for this length of appointment */}
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const k = d.format('YYYY-MM-DD')
          const free = freeStarts(d, busyByDay.get(k) ?? [], duration, now).filter((s) => s.free).length
          const past = d.isBefore(now, 'day')
          const sunday = d.day() === 0
          const isSel = k === date
          return (
            <button
              key={k}
              type="button"
              disabled={past}
              onClick={() => {
                // keep the time if it's free that day, otherwise jump to the first free one
                const opts = freeStarts(d, busyByDay.get(k) ?? [], duration, now)
                const keep = opts.find((o) => o.start === selected && o.free)
                const first = opts.find((o) => o.free)
                onPick(k, keep ? time : first ? hm(first.start) : time)
              }}
              className={cx(
                'num flex flex-col items-center rounded-md border px-0.5 py-1.5 leading-tight transition-colors disabled:opacity-35',
                isSel
                  ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-500 dark:bg-brand-500'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600',
              )}
            >
              <span className={cx('text-[0.75rem]', isSel ? 'text-white/80' : sunday ? 'text-rose-500' : 'text-slate-500')}>{d.format('dd')}</span>
              <span className="font-semibold">{d.date()}</span>
              <span
                className={cx(
                  'mt-0.5 text-[0.7rem] font-medium',
                  isSel ? 'text-white' : past ? 'text-slate-400' : free === 0 ? 'text-rose-600 dark:text-rose-400' : free <= 4 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400',
                )}
              >
                {past ? '–' : isLoading ? '…' : free ? `ว่าง ${free}` : 'เต็ม'}
              </span>
            </button>
          )
        })}
      </div>

      {/* The chosen day's start times */}
      <div className="mt-3 space-y-2">
        {PERIODS.map((p) => {
          const items = slots.filter((s) => s.start >= p.from && s.start < p.to)
          if (!items.length) return null
          return (
            <div key={p.label} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-2">
              <span className="pt-1 text-sm text-slate-500">{p.label}</span>
              <div className="flex flex-wrap gap-1">
                {items.map((s) => {
                  const isSel = s.start === selected
                  return (
                    <button
                      key={s.start}
                      type="button"
                      disabled={!s.free}
                      title={s.free ? `${hm(s.start)}–${hm(s.start + duration)} น.` : `ไม่ว่าง (คุณ${s.who})`}
                      onClick={() => onPick(date, hm(s.start))}
                      className={cx(
                        'num rounded-md border px-2 py-0.5 text-sm transition-[background-color,border-color,transform] duration-100 active:scale-95',
                        isSel && s.free && 'border-brand-600 bg-brand-600 font-semibold text-white dark:border-brand-500 dark:bg-brand-500',
                        !isSel && s.free && 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-500/10',
                        !s.free && 'cursor-not-allowed border-transparent bg-slate-200/70 text-slate-400 line-through dark:bg-slate-800 dark:text-slate-600',
                      )}
                    >
                      {hm(s.start)}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
        {!slots.length && <p className="py-2 text-center text-sm text-slate-500">ไม่มีช่วงเวลาให้เลือกในวันนี้</p>}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 text-[0.75rem] text-slate-500">
        <span><span className="mr-1 inline-block size-2 rounded-sm border border-emerald-400" />ว่าง</span>
        <span><span className="mr-1 inline-block size-2 rounded-sm bg-slate-300 dark:bg-slate-700" />มีนัดแล้ว</span>
        <span>กดเวลาเพื่อเลือก</span>
      </p>
    </div>
  )
}
