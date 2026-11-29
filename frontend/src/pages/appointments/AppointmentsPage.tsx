import { useMemo, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import thLocale from '@fullcalendar/core/locales/th'
import type { EventContentArg, EventDropArg } from '@fullcalendar/core'
import type { EventResizeDoneArg } from '@fullcalendar/interaction'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { appointmentStatusLabel, dayjs } from '@/lib/format'
import type { Appointment, AppointmentStatus } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Button, Card, PageHeader, Select, Status, cx } from '@/components/ui'
import { toast } from '@/components/toast'
import { AppointmentFormModal, type AppointmentDraft } from './AppointmentFormModal'
import { AppointmentDetailModal } from './AppointmentDetailModal'
import { CLINIC_HOURS, statusEventClass, statusTone, useDentists } from './shared'

type View = 'timeGridDay' | 'timeGridWeek'
const isPhone = () => window.matchMedia('(max-width: 639px)').matches
const LEGEND: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'ARRIVED', 'NO_SHOW', 'CANCELLED']

export function AppointmentsPage() {
  const { user, can } = useAuth()
  const qc = useQueryClient()
  const calRef = useRef<FullCalendar>(null)
  const { data: dentists = [] } = useDentists()

  const [view, setView] = useState<View>(() => (isPhone() ? 'timeGridDay' : 'timeGridWeek'))
  const [range, setRange] = useState<{ start: Date; end: Date } | null>(null)
  // Dentists land on their own schedule; everyone else sees the whole clinic
  const [dentistId, setDentistId] = useState<number | ''>(user?.role === 'DENTIST' ? user.id : '')
  const [showCancelled, setShowCancelled] = useState(false)
  const [draft, setDraft] = useState<AppointmentDraft | null>(null)
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const { data: appointments = [], isFetching } = useQuery({
    queryKey: ['appointments', range?.start.toISOString(), range?.end.toISOString(), dentistId],
    queryFn: () =>
      api
        .get<Appointment[]>('/appointments', {
          params: { from: range!.start.toISOString(), to: range!.end.toISOString(), dentistId: dentistId || undefined },
        })
        .then((r) => r.data),
    enabled: !!range,
    placeholderData: (prev) => prev,
  })

  const visible = useMemo(() => appointments.filter((a) => showCancelled || a.status !== 'CANCELLED'), [appointments, showCancelled])
  const selected = appointments.find((a) => a.id === selectedId) ?? null
  const manage = can('ADMIN', 'STAFF')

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

  const title = range
    ? view === 'timeGridDay'
      ? dayjs(range.start).format('ddd D MMM BBBB')
      : `${dayjs(range.start).format('D MMM')} – ${dayjs(range.end).subtract(1, 'day').format('D MMM BBBB')}`
    : ''
  const api_ = () => calRef.current?.getApi()

  /** Drag or resize on the calendar = reschedule. The server re-checks overlaps; on error the event snaps back. */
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

  return (
    <>
      <PageHeader
        title="ตารางนัดหมาย"
        meta={<span className="num">{visible.length} นัด</span>}
        actions={
          <Button onClick={() => setDraft({ dentistId: dentistId || undefined })}>
            <Plus className="size-4" /> นัดหมายใหม่
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="flex items-center gap-1">
            <Button variant="secondary" className="h-9 px-2" onClick={() => api_()?.prev()} aria-label="ก่อนหน้า">
              <ChevronLeft className="size-4" />
            </Button>
            <Button variant="secondary" className="h-9" onClick={() => api_()?.today()}>วันนี้</Button>
            <Button variant="secondary" className="h-9 px-2" onClick={() => api_()?.next()} aria-label="ถัดไป">
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <h2 className={cx('num min-w-0 flex-1 truncate px-1 text-lg font-semibold transition-opacity', isFetching && 'opacity-60')}>{title}</h2>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <div role="tablist" className="flex rounded-md border border-slate-300 p-0.5 dark:border-slate-700">
              {(['timeGridDay', 'timeGridWeek'] as View[]).map((v) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => {
                    setView(v)
                    api_()?.changeView(v)
                  }}
                  className={cx(
                    'rounded px-3 py-1 text-sm font-medium transition-colors',
                    view === v ? 'bg-brand-600 text-white dark:bg-brand-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  {v === 'timeGridDay' ? 'วัน' : 'สัปดาห์'}
                </button>
              ))}
            </div>
            <Select value={dentistId} onChange={(e) => setDentistId(e.target.value ? Number(e.target.value) : '')} className="h-9 min-w-0 flex-1 sm:w-56 sm:flex-none" aria-label="กรองตามทันตแพทย์">
              <option value="">ทันตแพทย์ทุกคน</option>
              {dentists.map((d) => (
                <option key={d.id} value={d.id}>{d.fullName}</option>
              ))}
            </Select>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          {LEGEND.filter((s) => s !== 'CANCELLED').map((s) => (
            <Status key={s} tone={statusTone[s]}>{appointmentStatusLabel[s]}</Status>
          ))}
          <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} className="size-4 accent-brand-600" />
            แสดงนัดที่ยกเลิก
          </label>
        </div>

        <div className="ortho-calendar">
          <FullCalendar
            ref={calRef}
            plugins={[timeGridPlugin, interactionPlugin]}
            initialView={view}
            locale={thLocale}
            headerToolbar={false}
            allDaySlot={false}
            slotMinTime={CLINIC_HOURS.start}
            slotMaxTime={CLINIC_HOURS.end}
            slotDuration="00:15:00"
            slotLabelInterval="01:00"
            slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            dayHeaderContent={(arg) => (
              <span className={cx('num', arg.isToday && 'font-semibold text-brand-700 dark:text-brand-300')}>
                {dayjs(arg.date).format(view === 'timeGridDay' ? 'dddd D MMM' : 'ddd D')}
              </span>
            )}
            businessHours={{ daysOfWeek: [1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '19:00' }}
            nowIndicator
            height="auto"
            expandRows
            stickyHeaderDates
            scrollTime={dayjs().format('HH:00')}
            events={events}
            datesSet={(info) => setRange({ start: info.start, end: info.end })}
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
      </Card>

      <AppointmentFormModal open={!!draft} draft={draft ?? undefined} onClose={() => setDraft(null)} />
      <AppointmentFormModal open={!!rescheduling} appointment={rescheduling} onClose={() => setRescheduling(null)} />
      <AppointmentDetailModal
        appointment={selected}
        onClose={() => setSelectedId(null)}
        onReschedule={(a) => {
          setSelectedId(null)
          setRescheduling(a)
        }}
      />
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
