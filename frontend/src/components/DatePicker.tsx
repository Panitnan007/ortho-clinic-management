import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { dayjs } from '@/lib/format'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Day = ReturnType<typeof dayjs>
type View = 'days' | 'months' | 'years'

const WEEKDAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา']
const ISO = 'YYYY-MM-DD'
const POPOVER_W = 296

/** Monday-first 6×7 grid that contains `month` */
function monthGrid(month: Day): Day[] {
  const first = month.startOf('month')
  const start = first.subtract((first.day() + 6) % 7, 'day')
  return Array.from({ length: 42 }, (_, i) => start.add(i, 'day'))
}

/**
 * Themed date picker replacing <input type="date">: Thai month names, Buddhist-era years, Monday-first weeks.
 * Click the month title to jump by month/year (needed for birth dates). Value and onChange use "YYYY-MM-DD".
 * Keyboard: ← → ↑ ↓ move a day/week, PageUp/PageDown a month, Enter picks, Esc closes.
 */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  format = 'D MMM BBBB',
  placeholder = 'เลือกวันที่',
  closedSundays,
  emptyView = 'days',
  id,
  name,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  onBlur,
}: {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  /** dayjs format for the closed field */
  format?: string
  placeholder?: string
  /** Grey out Sundays (clinic closed) — still selectable, only a hint */
  closedSundays?: boolean
  /** First view when nothing is chosen yet — 'years' suits birth dates */
  emptyView?: View
  id?: string
  name?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
  onBlur?: () => void
}) {
  const selected = value ? dayjs(value) : null
  const today = dayjs().startOf('day')
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>('days')
  const [month, setMonth] = useState<Day>(() => (selected ?? today).startOf('month'))
  const [focus, setFocus] = useState<Day>(() => selected ?? today)
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const outOfRange = (d: Day) => (!!min && d.isBefore(min, 'day')) || (!!max && d.isAfter(max, 'day'))

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect()
    if (!r) return
    const gap = 6
    const height = 360
    const below = window.innerHeight - r.bottom - gap
    const up = below < height && r.top > below
    setPos({
      top: up ? r.top - gap : r.bottom + gap,
      left: Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_W - 8)),
      up,
    })
  }, [])

  const openPanel = () => {
    const start = selected ?? (min && today.isBefore(min) ? dayjs(min) : today)
    setFocus(start)
    setMonth(start.startOf('month'))
    setView(selected ? 'days' : emptyView)
    place()
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
    onBlur?.()
  }
  const pick = (d: Day) => {
    if (outOfRange(d)) return
    onChange(d.format(ISO))
    close()
  }

  useEffect(() => {
    if (!open) return
    const onMove = () => place()
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!triggerRef.current?.contains(t) && !panelRef.current?.contains(t)) close(false)
    }
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
      document.removeEventListener('mousedown', onDown)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, place])

  useLayoutEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true })
  }, [open])

  const moveFocus = (d: Day) => {
    setFocus(d)
    if (!d.isSame(month, 'month')) setMonth(d.startOf('month'))
  }

  function onKey(e: KeyboardEvent) {
    // keep Esc from also closing a surrounding modal
    e.nativeEvent.stopPropagation()
    if (e.key === 'Escape') {
      if (view !== 'days') setView('days')
      else close()
      e.preventDefault()
      return
    }
    if (e.key === 'Tab') return close(false)
    if (view !== 'days') return
    const step: Record<string, () => Day> = {
      ArrowLeft: () => focus.subtract(1, 'day'),
      ArrowRight: () => focus.add(1, 'day'),
      ArrowUp: () => focus.subtract(1, 'week'),
      ArrowDown: () => focus.add(1, 'week'),
      PageUp: () => focus.subtract(1, 'month'),
      PageDown: () => focus.add(1, 'month'),
    }
    if (step[e.key]) {
      moveFocus(step[e.key]())
      e.preventDefault()
    } else if (e.key === 'Enter' || e.key === ' ') {
      pick(focus)
      e.preventDefault()
    }
  }

  const navBtn =
    'grid size-8 place-items-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-white'

  const page = (dir: 1 | -1) => (view === 'days' ? month.add(dir, 'month') : month.add(dir * (view === 'months' ? 1 : 12), 'year'))
  // Years page: 12 years around the shown month
  const yearStart = month.year() - (month.year() % 12)

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        name={name}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        onClick={() => (open ? close() : openPanel())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            openPanel()
          }
        }}
        className={cx(
          'flex h-10 w-full min-w-0 items-center gap-2 rounded-md border bg-white px-3 text-left text-base text-slate-900 transition-[border-color,box-shadow] duration-150 outline-none',
          'border-slate-300 hover:border-slate-400 focus-visible:border-brand-500 focus-visible:ring-3 focus-visible:ring-brand-500/15',
          'aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600',
          open && 'border-brand-500 ring-3 ring-brand-500/15',
        )}
      >
        <CalendarDays className="size-4 shrink-0 text-slate-400" aria-hidden />
        <span className={cx('num min-w-0 flex-1 truncate', !selected && 'text-slate-500')}>{selected ? selected.format(format) : placeholder}</span>
        <ChevronDown className={cx('size-4 shrink-0 text-slate-400 transition-transform duration-200', open && 'rotate-180')} aria-hidden />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={ariaLabel ?? 'เลือกวันที่'}
            tabIndex={-1}
            onKeyDown={onKey}
            style={{ outline: 'none', position: 'fixed', left: pos.left, width: POPOVER_W, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
            className={cx(
              'z-[70] rounded-xl border border-slate-200 bg-white p-3 shadow-xl outline-none select-none dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/60',
              pos.up ? 'origin-bottom animate-dropdown-up' : 'origin-top animate-dropdown',
            )}
          >
            {/* Header: title switches view, arrows page by month / year / 12 years */}
            <div className="mb-2 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setView(view === 'days' ? 'months' : view === 'months' ? 'years' : 'days')}
                className="num flex flex-1 items-center gap-1 rounded-md px-2 py-1 text-left font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800"
              >
                {view === 'days' ? month.format('MMMM BBBB') : view === 'months' ? month.format('BBBB') : `${yearStart + 543}–${yearStart + 554}`}
                <ChevronDown className={cx('size-4 text-slate-400 transition-transform', view !== 'days' && 'rotate-180')} aria-hidden />
              </button>
              <button
                type="button"
                aria-label="ก่อนหน้า"
                className={navBtn}
                onClick={() => setMonth(page(-1))}
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                aria-label="ถัดไป"
                className={navBtn}
                onClick={() => setMonth(page(1))}
              >
                <ChevronRight className="size-4" />
              </button>
            </div>

            {view === 'days' && (
              <div key={month.format('YYYY-MM')} className="animate-fade-in">
                <div className="grid grid-cols-7 text-center text-xs font-medium text-slate-500">
                  {WEEKDAYS.map((w, i) => (
                    <span key={w} className={cx('py-1', i === 6 && closedSundays && 'text-rose-400/80')}>{w}</span>
                  ))}
                </div>
                <div role="grid" className="grid grid-cols-7 gap-0.5">
                  {monthGrid(month).map((d) => {
                    const inMonth = d.isSame(month, 'month')
                    const isSel = !!selected && d.isSame(selected, 'day')
                    const isToday = d.isSame(today, 'day')
                    const isFocus = d.isSame(focus, 'day')
                    const disabled = outOfRange(d)
                    const sunday = closedSundays && d.day() === 0
                    return (
                      <button
                        key={d.format(ISO)}
                        type="button"
                        role="gridcell"
                        tabIndex={-1}
                        aria-selected={isSel}
                        aria-current={isToday ? 'date' : undefined}
                        disabled={disabled}
                        title={sunday ? 'คลินิกปิดวันอาทิตย์' : undefined}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(d)}
                        className={cx(
                          'num relative grid h-9 place-items-center rounded-lg text-[0.95rem] transition-[background-color,color,transform] duration-100 active:scale-90',
                          disabled && 'cursor-not-allowed text-slate-300 line-through decoration-slate-300/70 dark:text-slate-700 dark:decoration-slate-700',
                          !disabled && !isSel && (inMonth ? 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800' : 'text-slate-400 hover:bg-slate-100 dark:text-slate-600 dark:hover:bg-slate-800'),
                          !disabled && !isSel && sunday && 'text-rose-400 dark:text-rose-400/70',
                          isSel && 'bg-brand-600 font-semibold text-white shadow-sm dark:bg-brand-500',
                          isFocus && !isSel && 'ring-2 ring-brand-500/40 ring-inset',
                          isToday && !isSel && 'font-semibold text-brand-700 dark:text-brand-300',
                        )}
                      >
                        {d.date()}
                        {isToday && <span className={cx('absolute bottom-1 size-1 rounded-full', isSel ? 'bg-white' : 'bg-brand-600 dark:bg-brand-300')} aria-hidden />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {view === 'months' && (
              <div className="grid animate-fade-in grid-cols-3 gap-1.5 py-1">
                {Array.from({ length: 12 }, (_, m) => {
                  const d = month.month(m)
                  const isSel = !!selected && d.isSame(selected, 'month')
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMonth(d.startOf('month'))
                        setView('days')
                      }}
                      className={cx(
                        'rounded-lg py-2.5 text-[0.95rem] transition-colors',
                        isSel ? 'bg-brand-600 font-semibold text-white dark:bg-brand-500' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
                        d.isSame(today, 'month') && !isSel && 'font-semibold text-brand-700 dark:text-brand-300',
                      )}
                    >
                      {d.format('MMM')}
                    </button>
                  )
                })}
              </div>
            )}

            {view === 'years' && (
              <div className="grid animate-fade-in grid-cols-3 gap-1.5 py-1">
                {Array.from({ length: 12 }, (_, i) => {
                  const y = yearStart + i
                  const isSel = selected?.year() === y
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => {
                        setMonth(month.year(y))
                        setView('months')
                      }}
                      className={cx(
                        'num rounded-lg py-2.5 text-[0.95rem] transition-colors',
                        isSel ? 'bg-brand-600 font-semibold text-white dark:bg-brand-500' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
                        y === today.year() && !isSel && 'font-semibold text-brand-700 dark:text-brand-300',
                      )}
                    >
                      {y + 543}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
              <span className="num text-sm text-slate-500">{selected ? selected.format('dddd D MMM BBBB') : 'ยังไม่ได้เลือก'}</span>
              <button
                type="button"
                disabled={outOfRange(today)}
                onClick={() => pick(today)}
                className="rounded-md px-2.5 py-1 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-40 dark:text-brand-300 dark:hover:bg-brand-900/30"
              >
                วันนี้
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
