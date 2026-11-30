import { Fragment, useEffect, useState } from 'react'
import { Moon, Plus, Sun, Sunrise } from 'lucide-react'
import { appointmentStatusLabel, dayjs, fmtTime } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { Avatar, Status, cx } from '@/components/ui'
import { fmtDuration, statusTone } from './shared'

type Dayjs = ReturnType<typeof dayjs>

// ─── Week strip ───

/** Seven day pills for the week containing `selected`; dots show how busy each day is. */
export function WeekStrip({ selected, counts, onSelect }: { selected: Dayjs; counts: Map<string, number>; onSelect: (d: Dayjs) => void }) {
  const monday = startOfWeek(selected)
  const today = dayjs().format('YYYY-MM-DD')
  return (
    <div role="tablist" aria-label="เลือกวัน" className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {Array.from({ length: 7 }, (_, i) => {
        const d = monday.add(i, 'day')
        const key = d.format('YYYY-MM-DD')
        const isSelected = d.isSame(selected, 'day')
        const isToday = key === today
        const count = counts.get(key) ?? 0
        return (
          <button
            key={key}
            role="tab"
            aria-selected={isSelected}
            aria-label={`${d.format('dddd D MMMM')} ${count} นัด`}
            onClick={() => onSelect(d)}
            className={cx(
              'flex flex-col items-center gap-0.5 rounded-xl border py-2 transition-[background-color,border-color,color,transform] duration-200 active:scale-95',
              isSelected
                ? 'border-brand-600 bg-brand-600 text-white shadow-sm dark:border-brand-500 dark:bg-brand-500'
                : isToday
                  ? 'border-brand-400 bg-white text-brand-700 dark:border-brand-500 dark:bg-slate-900 dark:text-brand-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            <span className={cx('text-[0.8rem]', isSelected ? 'text-white/85' : 'text-slate-500')}>{d.format('dd')}</span>
            <span className="num text-lg leading-tight font-semibold">{d.date()}</span>
            {/* up to 3 dots: a quick sense of load without reading numbers */}
            <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
              {Array.from({ length: Math.min(count, 3) }, (_, j) => (
                <span key={j} className={cx('size-1 rounded-full', isSelected ? 'bg-white' : 'bg-brand-500')} />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function startOfWeek(d: Dayjs): Dayjs {
  // Monday-first week, like a Thai clinic diary
  const offset = (d.day() + 6) % 7
  return d.subtract(offset, 'day').startOf('day')
}

// ─── Day agenda ───

const PERIODS = [
  { key: 'morning', label: 'ช่วงเช้า', range: '08:00–12:00', from: 0, to: 12, slot: '09:00', icon: Sunrise, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  { key: 'afternoon', label: 'ช่วงบ่าย', range: '12:00–17:00', from: 12, to: 17, slot: '13:00', icon: Sun, tone: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300' },
  { key: 'evening', label: 'ช่วงเย็น', range: '17:00–20:00', from: 17, to: 24, slot: '17:00', icon: Moon, tone: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' },
] as const

const statusBar: Record<Appointment['status'], string> = {
  PENDING: 'bg-amber-500',
  CONFIRMED: 'bg-brand-600 dark:bg-brand-400',
  ARRIVED: 'bg-emerald-500',
  NO_SHOW: 'bg-rose-500',
  CANCELLED: 'bg-slate-300 dark:bg-slate-600',
}

/** The selected day as a time-ordered list, grouped into morning / afternoon / evening. */
export function DayAgenda({
  day,
  appointments,
  showDentist,
  onOpen,
  onAdd,
}: {
  day: Dayjs
  appointments: Appointment[]
  showDentist: boolean
  onOpen: (a: Appointment) => void
  onAdd: (start: Date) => void
}) {
  const now = useNow()
  const isToday = day.isSame(now, 'day')
  const canBook = !day.endOf('day').isBefore(now)
  // The "now" line lives in the period that contains the current time, before that period's next appointment
  const nowHour = now.hour()

  const counts = {
    total: appointments.filter((a) => a.status !== 'CANCELLED').length,
    confirmed: appointments.filter((a) => a.status === 'CONFIRMED').length,
    pending: appointments.filter((a) => a.status === 'PENDING').length,
    arrived: appointments.filter((a) => a.status === 'ARRIVED').length,
  }

  return (
    <div key={day.format('YYYY-MM-DD')} className="animate-fade-in">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          {day.format('dddd D MMMM')}
          {isToday && <span className="ml-2 text-sm font-medium text-brand-600 dark:text-brand-300">วันนี้</span>}
        </h3>
        <p className="num text-sm text-slate-500">
          {counts.total} นัด
          {counts.confirmed > 0 && ` · ยืนยันแล้ว ${counts.confirmed}`}
          {counts.pending > 0 && ` · รอยืนยัน ${counts.pending}`}
          {counts.arrived > 0 && ` · มาแล้ว ${counts.arrived}`}
        </p>
      </div>

      <div className="space-y-6">
        {PERIODS.map((p) => {
          const items = appointments.filter((a) => {
            const h = dayjs(a.startAt).hour()
            return h >= p.from && h < p.to
          })
          const lineHere = isToday && nowHour >= p.from && nowHour < p.to
          const lineBeforeId = lineHere ? items.find((a) => dayjs(a.startAt).isAfter(now))?.id : undefined
          const lineAtEnd = lineHere && lineBeforeId === undefined
          const addAt = canBook ? suggestStart(day, p, items, now) : null
          return (
            <section key={p.key} aria-label={p.label}>
              <div className="mb-2 flex items-center gap-3">
                <h4 className={cx('inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-sm font-semibold', p.tone)}>
                  <p.icon className="size-4" strokeWidth={2} />
                  {p.label}
                </h4>
                <span className="num text-sm text-slate-400">{p.range}</span>
                <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              {items.length === 0 && lineHere && (
                <ol className="mb-2">
                  <NowLine now={now} />
                </ol>
              )}
              {items.length === 0 ? (
                addAt ? (
                  <AddButton at={addAt} label={`ว่าง — เพิ่มนัด${p.label}`} onAdd={onAdd} />
                ) : (
                  <p className="py-2 text-sm text-slate-400">ไม่มีนัด</p>
                )
              ) : (
                <ol className="space-y-2">
                  {items.map((a, i) => (
                    <Fragment key={a.id}>
                      {a.id === lineBeforeId && <NowLine now={now} />}
                      <li style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }} className="animate-row-in">
                        <AgendaItem a={a} showDentist={showDentist} onOpen={onOpen} />
                      </li>
                    </Fragment>
                  ))}
                  {lineAtEnd && <NowLine now={now} />}
                  {/* Book right after the last appointment of this period */}
                  {addAt && (
                    <li className="pl-[4.5rem] sm:pl-[5.25rem]">
                      <AddButton at={addAt} label={`เพิ่มนัด ${addAt.format('HH:mm')} น.`} onAdd={onAdd} compact />
                    </li>
                  )}
                </ol>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Where a new booking in this period would start: right after the period's last appointment
 * (or at its opening), never in the past. null when the period has no time left.
 */
function suggestStart(day: Dayjs, p: (typeof PERIODS)[number], items: Appointment[], now: Dayjs): Dayjs | null {
  const at_ = (hm: string) => day.hour(Number(hm.slice(0, 2))).minute(Number(hm.slice(3, 5))).second(0).millisecond(0)
  const open = at_(p.slot)
  const close = at_(p.range.slice(-5))
  let at = items
    .filter((a) => a.status !== 'CANCELLED')
    .reduce((t, a) => (dayjs(a.endAt).isAfter(t) ? dayjs(a.endAt) : t), open)
  if (at.isBefore(now)) {
    // next quarter hour from now
    const m = now.minute()
    at = now.minute(m + (15 - (m % 15))).second(0).millisecond(0)
  }
  return at.add(15, 'minute').isAfter(close) ? null : at
}

function AddButton({ at, label, onAdd, compact }: { at: Dayjs; label: string; onAdd: (start: Date) => void; compact?: boolean }) {
  return (
    <button
      onClick={() => onAdd(at.toDate())}
      className={cx(
        'flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 text-sm text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-700 dark:border-slate-700 dark:hover:border-brand-500 dark:hover:bg-slate-800/50 dark:hover:text-brand-200',
        compact ? 'py-2' : 'py-3',
      )}
    >
      <Plus className="size-4" /> <span className="num">{label}</span>
    </button>
  )
}

function AgendaItem({ a, showDentist, onOpen }: { a: Appointment; showDentist: boolean; onOpen: (a: Appointment) => void }) {
  const minutes = dayjs(a.endAt).diff(a.startAt, 'minute')
  const done = a.status === 'ARRIVED' || a.status === 'NO_SHOW' || a.status === 'CANCELLED'
  return (
    <button
      onClick={() => onOpen(a)}
      className="group grid w-full grid-cols-[3.75rem_1fr] gap-3 text-left sm:grid-cols-[4.5rem_1fr]"
    >
      <div className="num pt-2.5 text-right leading-tight">
        <div className={cx('font-semibold', done ? 'text-slate-400' : 'text-slate-900 dark:text-white')}>{fmtTime(a.startAt)}</div>
        {/* start – end, so the booked range reads without arithmetic */}
        <div className={cx('text-[0.9rem]', done ? 'text-slate-400' : 'text-slate-600 dark:text-slate-300')}>
          <span aria-hidden>–</span>
          <span className="sr-only">ถึง</span> {fmtTime(a.endAt)}
        </div>
      </div>
      <div
        className={cx(
          'relative flex items-center gap-3 overflow-hidden rounded-lg border border-slate-200 bg-white py-2.5 pr-3 pl-4 transition-[border-color,box-shadow,transform] duration-150 group-hover:border-slate-300 group-hover:shadow-sm group-active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900 dark:group-hover:border-slate-700',
          a.status === 'CANCELLED' && 'opacity-60',
        )}
      >
        <span className={cx('absolute inset-y-0 left-0 w-1', statusBar[a.status])} aria-hidden />
        {/* phones: no avatar, the name gets the room */}
        <span className="hidden sm:block">
          <Avatar first={a.patient.firstName} last={a.patient.lastName} />
        </span>
        <div className="min-w-0 flex-1 leading-snug">
          <p className={cx('line-clamp-2 font-medium text-slate-900 dark:text-slate-100', a.status === 'CANCELLED' && 'line-through')}>
            {a.patient.firstName} {a.patient.lastName}
            {a.patient.nickname && <span className="font-normal text-slate-500"> ({a.patient.nickname})</span>}
          </p>
          <p className="truncate text-sm text-slate-500">
            {[fmtDuration(minutes), showDentist && a.dentist.fullName, a.reason].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="hidden shrink-0 sm:block">
          <Status tone={statusTone[a.status]}>{appointmentStatusLabel[a.status]}</Status>
        </div>
        {/* phones: status as a dot only, the label is in the detail sheet */}
        <span className={cx('size-2.5 shrink-0 rounded-full sm:hidden', statusBar[a.status])} title={appointmentStatusLabel[a.status]} />
      </div>
    </button>
  )
}

function NowLine({ now }: { now: Dayjs }) {
  return (
    <li className="grid grid-cols-[3.75rem_1fr] items-center gap-3 sm:grid-cols-[4.5rem_1fr]" aria-label={`ขณะนี้ ${now.format('HH:mm')} น.`}>
      <span className="num text-right text-[0.8rem] font-semibold text-rose-500">{now.format('HH:mm')}</span>
      <span className="relative h-px bg-rose-500">
        <span className="absolute -top-[3px] -left-1 size-[7px] rounded-full bg-rose-500" />
      </span>
    </li>
  )
}

/** Current time, refreshed every minute so the "now" line moves. */
function useNow() {
  const [now, setNow] = useState(() => dayjs())
  useEffect(() => {
    const t = setInterval(() => setNow(dayjs()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}
