import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { dayjs } from '@/lib/format'
import type { Appointment } from '@/lib/types'
import { Button, Modal, cx } from '@/components/ui'
import { startOfWeek } from './DayAgenda'

type Dayjs = ReturnType<typeof dayjs>

const WEEKDAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา']

/**
 * Whole-month overview: each day shows how many appointments (queue slots) it has,
 * shaded by load. Picking a day jumps the agenda to it.
 */
export function MonthPicker({
  open,
  onClose,
  selected,
  dentistId,
  onPick,
}: {
  open: boolean
  onClose: () => void
  selected: Dayjs
  dentistId: number | ''
  onPick: (d: Dayjs) => void
}) {
  const [month, setMonth] = useState(() => selected.startOf('month'))
  useEffect(() => {
    if (open) setMonth(selected.startOf('month'))
  }, [open, selected])

  // 6-week grid, Monday first — always 42 cells so the sheet doesn't jump in height
  const gridStart = startOfWeek(month)
  const gridEnd = gridStart.add(42, 'day')

  const { data = [], isFetching } = useQuery({
    queryKey: ['appointments', 'month', gridStart.toISOString(), dentistId],
    queryFn: () =>
      api
        .get<Appointment[]>('/appointments', {
          params: { from: gridStart.toISOString(), to: gridEnd.toISOString(), dentistId: dentistId || undefined },
        })
        .then((r) => r.data),
    enabled: open,
    placeholderData: (prev) => prev,
  })

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of data) {
      if (a.status === 'CANCELLED') continue
      const k = dayjs(a.startAt).format('YYYY-MM-DD')
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return m
  }, [data])
  const max = Math.max(1, ...counts.values())
  const monthTotal = [...counts.entries()].filter(([k]) => dayjs(k).isSame(month, 'month')).reduce((s, [, n]) => s + n, 0)
  const today = dayjs()

  const pick = (d: Dayjs) => {
    onPick(d.startOf('day'))
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="เลือกวัน">
      <div className="flex items-center gap-1">
        <Button variant="ghost" className="h-9 px-2" onClick={() => setMonth(month.subtract(1, 'month'))} aria-label="เดือนก่อน">
          <ChevronLeft className="size-5" />
        </Button>
        <div className={cx('flex-1 text-center transition-opacity', isFetching && 'opacity-60')}>
          <p className="text-lg font-semibold">{month.format('MMMM BBBB')}</p>
          <p className="num text-sm text-slate-500">ทั้งเดือน {monthTotal} คิว</p>
        </div>
        <Button variant="ghost" className="h-9 px-2" onClick={() => setMonth(month.add(1, 'month'))} aria-label="เดือนถัดไป">
          <ChevronRight className="size-5" />
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-sm text-slate-500">
        {WEEKDAYS.map((w) => (
          <div key={w} className="pb-1">{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 42 }, (_, i) => {
          const d = gridStart.add(i, 'day')
          const key = d.format('YYYY-MM-DD')
          const n = counts.get(key) ?? 0
          const inMonth = d.isSame(month, 'month')
          const isSelected = d.isSame(selected, 'day')
          const isToday = d.isSame(today, 'day')
          // load shading: 4 steps from light to strong
          const level = n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4))
          return (
            <button
              key={key}
              onClick={() => pick(d)}
              aria-label={`${d.format('D MMMM')} ${n} คิว`}
              aria-current={isToday ? 'date' : undefined}
              className={cx(
                'flex aspect-square flex-col items-center justify-center rounded-lg border transition-[background-color,border-color,transform] duration-150 active:scale-95 sm:aspect-[1/0.9]',
                !inMonth && 'opacity-35',
                isSelected
                  ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-500 dark:bg-brand-500'
                  : cx(
                      isToday ? 'border-brand-500' : 'border-transparent',
                      ['bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800', 'bg-brand-50 dark:bg-brand-900/25', 'bg-brand-100 dark:bg-brand-900/45', 'bg-brand-200/80 dark:bg-brand-800/60', 'bg-brand-300/70 dark:bg-brand-700/70'][level],
                    ),
              )}
            >
              <span className={cx('num leading-tight font-semibold', isToday && !isSelected && 'text-brand-700 dark:text-brand-300')}>{d.date()}</span>
              <span className={cx('num text-[0.72rem] leading-tight', isSelected ? 'text-white/85' : n ? 'text-slate-600 dark:text-slate-300' : 'text-transparent')}>
                {n} คิว
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[0.8rem] text-slate-500" aria-hidden>
          น้อย
          {['bg-brand-50 dark:bg-brand-900/25', 'bg-brand-100 dark:bg-brand-900/45', 'bg-brand-200/80 dark:bg-brand-800/60', 'bg-brand-300/70 dark:bg-brand-700/70'].map((c) => (
            <span key={c} className={cx('size-3.5 rounded', c)} />
          ))}
          มาก
        </div>
        <Button variant="secondary" className="h-9" onClick={() => pick(today)}>
          วันนี้
        </Button>
      </div>
    </Modal>
  )
}
