import { useEffect, useMemo, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import thLocale from '@fullcalendar/core/locales/th'
import type { EventContentArg, EventDropArg } from '@fullcalendar/core'
import type { EventResizeDoneArg } from '@fullcalendar/interaction'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { appointmentStatusLabel, dayjs } from '@/lib/format'
import type { Appointment, AppointmentStatus } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Button, Card, PageHeader, Status, cx } from '@/components/ui'
import { Select } from '@/components/Select'
import { toast } from '@/components/toast'
import { AppointmentFormModal, type AppointmentDraft } from './AppointmentFormModal'
import { AppointmentDetailModal } from './AppointmentDetailModal'
import { DayAgenda, WeekStrip, startOfWeek } from './DayAgenda'
import { MonthPicker } from './MonthPicker'
import { VisitFormModal } from '../visits/VisitFormModal'
import { CLINIC_HOURS, statusEventClass, statusTone, useDentists } from './shared'

type View = 'day' | 'week'
const LEGEND: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'ARRIVED', 'NO_SHOW']

function useIsPhone() {
  const query = '(max-width: 639px)'
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setPhone(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return phone
}

export function AppointmentsPage() {
  const { user, can } = useAuth()
  const qc = useQueryClient()
  const calRef = useRef<FullCalendar>(null)
  const { data: dentists = [] } = useDentists()
  const phone = useIsPhone()

  // The selected day drives everything: the week strip, the day list and the week grid
  const [day, setDay] = useState(() => dayjs().startOf('day'))
  const [view, setView] = useState<View>('day')
  // Dentists land on their own schedule; everyone else sees the whole clinic
  const [dentistId, setDentistId] = useState<number | ''>(user?.role === 'DENTIST' ? user.id : '')
  const [showCancelled, setShowCancelled] = useState(false)
  const [draft, setDraft] = useState<AppointmentDraft | null>(null)
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [monthOpen, setMonthOpen] = useState(false)
  const [visitFor, setVisitFor] = useState<Appointment | null>(null)

  const effectiveView: View = phone ? 'day' : view
  const weekStart = startOfWeek(day)
  const weekEnd = weekStart.add(7, 'day')

  // One request per week serves the strip's dots, the day list and the grid
  const { data: appointments = [], isFetching } = useQuery({
    queryKey: ['appointments', weekStart.toISOString(), dentistId],
    queryFn: () =>
      api
        .get<Appointment[]>('/appointments', {
          params: { from: weekStart.toISOString(), to: weekEnd.toISOString(), dentistId: dentistId || undefined },
        })
        .then((r) => r.data),
    placeholderData: (prev) => prev,
  })

  const visible = useMemo(() => appointments.filter((a) => showCancelled || a.status !== 'CANCELLED'), [appointments, showCancelled])
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of appointments) {
      if (a.status === 'CANCELLED') continue
      const k = dayjs(a.startAt).format('YYYY-MM-DD')
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return m
  }, [appointments])
  const dayItems = useMemo(() => visible.filter((a) => dayjs(a.startAt).isSame(day, 'day')), [visible, day])
  const selected = appointments.find((a) => a.id === selectedId) ?? null
  const manage = can('ADMIN', 'STAFF')

  // Keep the week grid on the selected week
  useEffect(() => {
    calRef.current?.getApi().gotoDate(day.toDate())
  }, [day, effectiveView])

  const events = useMemo(
    () =>
      visible.map((a) => ({
        id: String(a.id),
        start: a.startAt,
        end: a.endAt,
        // Only upcoming appointments can be dragged to a new time
        editable: manage && (a.status === 'PENDING' || a.status === 'CONFIRMED'),
        extendedProps: { appointment: a },
      })),
    [visible, manage],
  )

  /** Drag or resize on the grid = reschedule. The server re-checks overlaps; on error the event snaps back. */
  async function onMove(info: EventDropArg | EventResizeDoneArg) {
    const a = info.event.extendedProps.appointment as Appointment
    try {
      await api.patch(`/appointments/${a.id}/reschedule`, { startAt: info.event.start!.toISOString(), endAt: info.event.end!.toISOString() })
      toast.success(`เลื่อนนัดคุณ${a.patient.firstName} เป็น ${dayjs(info.event.start!).format('D MMM HH:mm')} น. (รอยืนยัน)`)
      qc.invalidateQueries({ queryKey: ['appointments'] })
    } catch (e) {
      info.revert()
      toast.error(errorMessage(e))
    }
  }

  const sameMonth = weekStart.month() === weekEnd.subtract(1, 'day').month()
  const monthLabel = sameMonth
    ? weekStart.format('MMMM BBBB')
    : `${weekStart.format('MMM')} – ${weekEnd.subtract(1, 'day').format('MMM BBBB')}`

  return (
    <>
      <PageHeader
        title="ตารางนัดหมาย"
        actions={
          <Button onClick={() => setDraft({ dentistId: dentistId || undefined })}>
            <Plus className="size-4" /> นัดหมายใหม่
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {/* Month + week navigation, view switch, dentist filter */}
        <div className="space-y-3 border-b border-slate-200 p-3 sm:p-4 dark:border-slate-800">
          {/* ‹ month › on one line, like a phone date picker; "today" sits at the end */}
          <div className="flex items-center gap-1">
            <Button variant="ghost" className="h-9 shrink-0 px-2" onClick={() => setDay(day.subtract(7, 'day'))} aria-label="สัปดาห์ก่อน">
              <ChevronLeft className="size-5" />
            </Button>
            {/* The month label also opens the month view */}
            <button
              onClick={() => setMonthOpen(true)}
              className={cx('num min-w-0 flex-1 truncate rounded-md px-2 py-1 text-center text-lg font-semibold transition-[opacity,background-color] hover:bg-slate-100 sm:flex-none dark:hover:bg-slate-800', isFetching && 'opacity-60')}
            >
              {monthLabel}
            </button>
            <Button variant="ghost" className="h-9 shrink-0 px-2" onClick={() => setDay(day.add(7, 'day'))} aria-label="สัปดาห์ถัดไป">
              <ChevronRight className="size-5" />
            </Button>
            <Button variant="secondary" className="ml-1 h-9 shrink-0 px-2.5 text-sm sm:ml-auto sm:px-3" onClick={() => setMonthOpen(true)} aria-label="ดูทั้งเดือน">
              <CalendarDays className="size-4" />
              <span className="hidden sm:inline">ดูทั้งเดือน</span>
            </Button>
          </div>

          <WeekStrip selected={day} counts={counts} onSelect={setDay} />

          <div className="flex flex-wrap items-center gap-2">
            {!phone && (
              <div role="tablist" aria-label="มุมมอง" className="flex rounded-md border border-slate-300 p-0.5 dark:border-slate-700">
                {(['day', 'week'] as View[]).map((v) => (
                  <button
                    key={v}
                    role="tab"
                    aria-selected={view === v}
                    onClick={() => setView(v)}
                    className={cx(
                      'rounded px-3 py-1 text-sm font-medium transition-colors',
                      view === v ? 'bg-brand-600 text-white dark:bg-brand-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                    )}
                  >
                    {v === 'day' ? 'รายวัน' : 'ตารางสัปดาห์'}
                  </button>
                ))}
              </div>
            )}
            <Select value={dentistId} onChange={(e) => setDentistId(e.target.value ? Number(e.target.value) : '')} className="h-9 min-w-0 flex-1 sm:w-56 sm:flex-none" aria-label="กรองตามทันตแพทย์">
              <option value="">ทันตแพทย์ทุกคน</option>
              {dentists.map((d) => (
                <option key={d.id} value={d.id}>{d.fullName}</option>
              ))}
            </Select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-slate-600 sm:ml-auto dark:text-slate-400">
              <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} className="size-4 accent-brand-600" />
              แสดงนัดที่ยกเลิก
            </label>
          </div>
        </div>

        {effectiveView === 'day' ? (
          <div className="p-3 sm:p-5">
            <DayAgenda
              day={day}
              appointments={dayItems}
              showDentist={!dentistId}
              onOpen={(a) => setSelectedId(a.id)}
              onAdd={(start) => setDraft({ start, end: dayjs(start).add(30, 'minute').toDate(), dentistId: dentistId || undefined })}
            />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
              {LEGEND.map((s) => (
                <Status key={s} tone={statusTone[s]}>{appointmentStatusLabel[s]}</Status>
              ))}
            </div>
            <div className="ortho-calendar">
              <FullCalendar
                ref={calRef}
                plugins={[timeGridPlugin, interactionPlugin]}
                initialView="timeGridWeek"
                initialDate={day.toDate()}
                firstDay={1}
                locale={thLocale}
                headerToolbar={false}
                allDaySlot={false}
                slotMinTime={CLINIC_HOURS.start}
                slotMaxTime={CLINIC_HOURS.end}
                slotDuration="00:15:00"
                slotLabelInterval="01:00"
                slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
                dayHeaderContent={(arg) => (
                  <button
                    onClick={() => {
                      setDay(dayjs(arg.date).startOf('day'))
                      setView('day')
                    }}
                    className={cx('num rounded px-1.5 hover:bg-slate-100 dark:hover:bg-slate-800', arg.isToday && 'font-semibold text-brand-700 dark:text-brand-300')}
                    title="ดูรายวัน"
                  >
                    {dayjs(arg.date).format('ddd D')}
                  </button>
                )}
                businessHours={{ daysOfWeek: [1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '19:00' }}
                nowIndicator
                height="auto"
                expandRows
                stickyHeaderDates
                events={events}
                selectable
                selectMirror
                selectAllow={(sel) => sel.start >= new Date()}
                select={(sel) => {
                  setDraft({ start: sel.start, end: sel.end, dentistId: dentistId || undefined })
                  sel.view.calendar.unselect()
                }}
                eventClick={(info) => setSelectedId(Number(info.event.id))}
                eventDrop={onMove}
                eventResize={onMove}
                eventAllow={(span) => span.start >= new Date()}
                eventContent={(arg) => <EventChip arg={arg} showDentist={!dentistId} />}
                eventClassNames="ortho-event"
              />
            </div>
          </>
        )}
      </Card>

      <MonthPicker open={monthOpen} onClose={() => setMonthOpen(false)} selected={day} dentistId={dentistId} onPick={setDay} />
      <AppointmentFormModal open={!!draft} draft={draft ?? undefined} onClose={() => setDraft(null)} />
      <AppointmentFormModal open={!!rescheduling} appointment={rescheduling} onClose={() => setRescheduling(null)} />
      <AppointmentDetailModal
        appointment={selected}
        onClose={() => setSelectedId(null)}
        onReschedule={(a) => {
          setSelectedId(null)
          setRescheduling(a)
        }}
        onRecordVisit={(a) => {
          setSelectedId(null)
          setVisitFor(a)
        }}
      />
      <VisitFormModal open={!!visitFor} onClose={() => setVisitFor(null)} patient={visitFor?.patient ?? null} appointment={visitFor} />
    </>
  )
}

function EventChip({ arg, showDentist }: { arg: EventContentArg; showDentist: boolean }) {
  const a = arg.event.extendedProps.appointment as Appointment
  const minutes = dayjs(a.endAt).diff(a.startAt, 'minute')
  const short = minutes <= 20 // one line: time + name
  const roomy = minutes >= 45 // enough height for dentist and reason
  return (
    <div className={cx('h-full overflow-hidden rounded-[5px] border-l-[3px] px-1.5 py-0.5 text-[0.8rem] leading-snug transition-[filter] hover:brightness-95', statusEventClass[a.status])}>
      <div className={cx('flex gap-1.5', short ? 'items-center' : 'flex-col gap-0')}>
        <span className="num font-semibold">{arg.timeText}</span>
        <span className="truncate font-medium">
          {a.patient.firstName} {a.patient.nickname && `(${a.patient.nickname})`}
        </span>
      </div>
      {roomy && showDentist && <div className="truncate opacity-75">{a.dentist.fullName}</div>}
      {roomy && a.reason && <div className="truncate opacity-75">{a.reason}</div>}
    </div>
  )
}
