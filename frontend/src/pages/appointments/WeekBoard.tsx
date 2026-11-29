import { Plus } from 'lucide-react'
import { dayjs, fmtTime } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { cx } from '@/components/ui'
import { statusEventClass } from './shared'

type Dayjs = ReturnType<typeof dayjs>

/**
 * Week at a glance as seven columns of appointment cards, in time order, with no empty hour rows.
 * Unlike a time grid the height follows the number of bookings, so a quiet morning costs no space.
 */
export function WeekBoard({
  weekStart,
  selected,
  appointments,
  showDentist,
  onOpen,
  onPickDay,
  onAdd,
}: {
  weekStart: Dayjs
  selected: Dayjs
  appointments: Appointment[]
  showDentist: boolean
  onOpen: (a: Appointment) => void
  /** Header click: open that day in the day view */
  onPickDay: (d: Dayjs) => void
  onAdd: (d: Dayjs) => void
}) {
  const today = dayjs().startOf('day')
  const days = Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'))
  const byDay = new Map<string, Appointment[]>()
  for (const a of appointments.toSorted((x, y) => x.startAt.localeCompare(y.startAt))) {
    const k = dayjs(a.startAt).format('YYYY-MM-DD')
    byDay.set(k, [...(byDay.get(k) ?? []), a])
  }

  return (
    // Narrow tablets scroll sideways inside the card; phones use the day view instead
    <div className="thin-scrollbar overflow-x-auto">
      <div className="grid min-w-[56rem] grid-cols-7 divide-x divide-slate-200 dark:divide-slate-800">
        {days.map((d) => {
          const items = byDay.get(d.format('YYYY-MM-DD')) ?? []
          const isToday = d.isSame(today, 'day')
          const isSelected = d.isSame(selected, 'day')
          const closed = d.day() === 0
          const past = d.isBefore(today)
          return (
            <section key={d.format('YYYY-MM-DD')} className={cx('flex min-w-0 flex-col', closed && 'bg-slate-50/70 dark:bg-slate-950/40')}>
              <button
                onClick={() => onPickDay(d)}
                title="ดูรายวัน"
                className={cx(
                  'block min-w-0 border-b border-slate-200 px-3 py-2 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50',
                  isSelected && 'shadow-[inset_0_-2px_0] shadow-brand-600 dark:shadow-brand-400',
                )}
              >
                {/* Two short lines, never wrapping mid-word in a narrow column */}
                <span className={cx('num block truncate font-semibold whitespace-nowrap', isToday ? 'text-brand-700 dark:text-brand-300' : 'text-slate-800 dark:text-slate-100')}>
                  {d.format('ddd D')}
                </span>
                <span className="num flex items-center gap-1.5 text-sm whitespace-nowrap text-slate-500">
                  {isToday && <span className="rounded bg-brand-600 px-1.5 text-xs leading-5 font-medium text-white dark:bg-brand-500">วันนี้</span>}
                  {items.length ? `${items.length} คิว` : closed ? 'ปิด' : 'ว่าง'}
                </span>
              </button>

              <ol className="flex flex-1 flex-col gap-1.5 p-1.5">
                {items.map((a, i) => (
                  <li key={a.id} style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }} className="animate-row-in">
                    <button
                      onClick={() => onOpen(a)}
                      className={cx(
                        'block w-full rounded-md border-l-[3px] px-2 py-1.5 text-left text-[0.85rem] leading-snug transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.98] dark:hover:brightness-125',
                        statusEventClass[a.status],
                      )}
                    >
                      <span className="num block font-semibold">
                        {fmtTime(a.startAt)}–{fmtTime(a.endAt)}
                      </span>
                      <span className="block truncate font-medium">
                        {a.patient.firstName}
                        {a.patient.nickname && <span className="font-normal opacity-75"> ({a.patient.nickname})</span>}
                      </span>
                      {showDentist && <span className="block truncate text-[0.8rem] opacity-75">{a.dentist.fullName}</span>}
                      {a.reason && <span className="block truncate text-[0.8rem] opacity-75">{a.reason}</span>}
                    </button>
                  </li>
                ))}

                {!items.length && <li className="px-2 py-3 text-center text-sm text-slate-400 dark:text-slate-600">{closed ? 'คลินิกปิด' : 'ไม่มีนัด'}</li>}

                {!past && !closed && (
                  <li className="mt-auto pt-1">
                    <button
                      onClick={() => onAdd(d)}
                      className="flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-slate-300 py-1.5 text-sm text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:hover:border-brand-500 dark:hover:bg-brand-900/30 dark:hover:text-brand-200"
                    >
                      <Plus className="size-3.5" /> เพิ่มนัด
                    </button>
                  </li>
                )}
              </ol>
            </section>
          )
        })}
      </div>
    </div>
  )
}
