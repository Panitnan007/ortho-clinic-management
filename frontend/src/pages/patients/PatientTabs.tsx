import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, ClipboardPlus, FilePlus2, List } from 'lucide-react'
import { api } from '@/lib/api'
import { appointmentStatusLabel, dayjs, downPercent, fmtDate, fmtMoney, fmtTime, planStatusLabel, planTypeLabel } from '@/lib/format'
import type { Appointment, Patient, TreatmentPlan } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Button, Card, CardHeader, EmptyState, Spinner, Status, cx } from '@/components/ui'
import { AppointmentFormModal, type AppointmentDraft } from '../appointments/AppointmentFormModal'
import { AppointmentDetailModal } from '../appointments/AppointmentDetailModal'
import { fmtDuration, statusTone } from '../appointments/shared'
import { VisitFormModal } from '../visits/VisitFormModal'
import { VisitList } from '../visits/VisitList'
import { PlanFormModal } from '../treatments/PlanFormModal'
import { planStatusTone, useVisits } from '../treatments/shared'

export function usePatientAppointments(patientId: number) {
  return useQuery({
    queryKey: ['appointments', 'patient', patientId],
    queryFn: () => api.get<Appointment[]>('/appointments', { params: { patientId } }).then((r) => r.data),
  })
}

export function usePatientPlans(patientId: number) {
  return useQuery({
    queryKey: ['plans', 'patient', patientId],
    queryFn: () => api.get<TreatmentPlan[]>('/treatment-plans', { params: { patientId } }).then((r) => r.data),
  })
}

// ─── นัดหมาย ───

/** Upcoming first (soonest at the top), then history (newest at the top). */
export function AppointmentsTab({ patient }: { patient: Patient }) {
  const { can } = useAuth()
  const { data = [], isLoading } = usePatientAppointments(patient.id)
  const [draft, setDraft] = useState<AppointmentDraft | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null)
  const [visitFor, setVisitFor] = useState<Appointment | null>(null)
  const [view, setView] = useState<'calendar' | 'list'>('calendar')

  const now = dayjs()
  const upcoming = data.filter((a) => dayjs(a.endAt).isAfter(now) && (a.status === 'PENDING' || a.status === 'CONFIRMED')).sort((a, b) => a.startAt.localeCompare(b.startAt))
  const history = data.filter((a) => !upcoming.includes(a)).sort((a, b) => b.startAt.localeCompare(a.startAt))
  const noShows = data.filter((a) => a.status === 'NO_SHOW').length
  const selected = data.find((a) => a.id === selectedId) ?? null

  if (isLoading) return <Spinner />

  const viewToggle = (
    <div role="tablist" aria-label="มุมมอง" className="flex rounded-md border border-slate-300 p-0.5 dark:border-slate-700">
      {(['calendar', 'list'] as const).map((v) => (
        <button
          key={v}
          role="tab"
          aria-selected={view === v}
          onClick={() => setView(v)}
          className={cx(
            'inline-flex items-center gap-1 rounded px-2.5 py-1 text-sm font-medium transition-colors',
            view === v ? 'bg-brand-600 text-white dark:bg-brand-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
        >
          {v === 'calendar' ? <CalendarDays className="size-4" /> : <List className="size-4" />}
          <span className="hidden sm:inline">{v === 'calendar' ? 'ปฏิทิน' : 'รายการ'}</span>
        </button>
      ))}
    </div>
  )
  const newButton = (
    <Button className="h-9 px-3 text-sm" onClick={() => setDraft({ patient })}>
      <CalendarPlus className="size-4" /> <span className="hidden sm:inline">นัดหมายใหม่</span>
    </Button>
  )

  return (
    <div className="space-y-5">
      {view === 'calendar' ? (
        <PatientCalendar
          appointments={data}
          noShows={noShows}
          next={upcoming[0]}
          actions={
            <div className="flex items-center gap-2">
              {viewToggle}
              {newButton}
            </div>
          }
          onOpen={(a) => setSelectedId(a.id)}
        />
      ) : (
        <>
          <Card>
            <CardHeader
              title={`นัดที่จะถึง (${upcoming.length})`}
              actions={
                <div className="flex items-center gap-2">
                  {viewToggle}
                  {newButton}
                </div>
              }
            />
            {upcoming.length ? <AppointmentRows items={upcoming} onOpen={(a) => setSelectedId(a.id)} /> : <EmptyState title="ไม่มีนัดที่จะถึง" />}
          </Card>

          <Card>
            <CardHeader
              title={`ประวัติการนัด (${history.length})`}
              actions={noShows > 0 && <span className="num text-sm text-rose-600 dark:text-rose-400">ไม่มาตามนัด {noShows} ครั้ง</span>}
            />
            {history.length ? <AppointmentRows items={history} onOpen={(a) => setSelectedId(a.id)} /> : <EmptyState title="ยังไม่มีประวัติการนัด" />}
          </Card>
        </>
      )}

      <AppointmentFormModal open={!!draft} draft={draft ?? undefined} onClose={() => setDraft(null)} />
      <AppointmentFormModal open={!!rescheduling} appointment={rescheduling} onClose={() => setRescheduling(null)} />
      <AppointmentDetailModal
        appointment={selected}
        onClose={() => setSelectedId(null)}
        onReschedule={(a) => {
          setSelectedId(null)
          setRescheduling(a)
        }}
        onRecordVisit={
          can('ADMIN', 'DENTIST')
            ? (a) => {
                setSelectedId(null)
                setVisitFor(a)
              }
            : undefined
        }
      />
      <VisitFormModal open={!!visitFor} onClose={() => setVisitFor(null)} patient={visitFor?.patient ?? null} appointment={visitFor} />
    </div>
  )
}

const WEEKDAYS = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา']

/** Status → chip colours in the calendar cells (same meaning as the status dots elsewhere) */
const chipClass: Record<Appointment['status'], string> = {
  PENDING: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
  CONFIRMED: 'bg-brand-100 text-brand-900 dark:bg-brand-500/25 dark:text-brand-100',
  ARRIVED: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200',
  NO_SHOW: 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400',
}
const dotClass: Record<Appointment['status'], string> = {
  PENDING: 'bg-amber-500',
  CONFIRMED: 'bg-brand-600 dark:bg-brand-400',
  ARRIVED: 'bg-emerald-500',
  NO_SHOW: 'bg-rose-500',
  CANCELLED: 'bg-slate-400',
}

/**
 * Month calendar of one patient's appointments. Cells show the time of each appointment (dots on phones);
 * tapping a day lists that day's appointments underneath, and each one opens the full appointment sheet.
 */
function PatientCalendar({
  appointments,
  noShows,
  next,
  actions,
  onOpen,
}: {
  appointments: Appointment[]
  noShows: number
  next?: Appointment
  actions: ReactNode
  onOpen: (a: Appointment) => void
}) {
  const today = dayjs().startOf('day')
  // Open on the month of the next appointment (that's usually what's asked), else this month
  const [month, setMonth] = useState(() => dayjs(next?.startAt ?? undefined).startOf('month'))
  const [picked, setPicked] = useState<string | null>(() => (next ? dayjs(next.startAt).format('YYYY-MM-DD') : null))

  const byDay = useMemo(() => {
    const m = new Map<string, Appointment[]>()
    for (const a of [...appointments].sort((x, y) => x.startAt.localeCompare(y.startAt))) {
      const k = dayjs(a.startAt).format('YYYY-MM-DD')
      m.set(k, [...(m.get(k) ?? []), a])
    }
    return m
  }, [appointments])

  const first = month.startOf('month')
  const gridStart = first.subtract((first.day() + 6) % 7, 'day')
  const weeks = Math.ceil(((first.day() + 6) % 7 + month.daysInMonth()) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => gridStart.add(i, 'day'))
  const inMonth = appointments.filter((a) => dayjs(a.startAt).isSame(month, 'month') && a.status !== 'CANCELLED').length
  const pickedItems = picked ? (byDay.get(picked) ?? []) : []

  const go = (m: ReturnType<typeof dayjs>) => {
    setMonth(m)
    setPicked(null)
  }

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-1">
            <button type="button" aria-label="เดือนก่อน" onClick={() => go(month.subtract(1, 'month'))} className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <ChevronLeft className="size-5" />
            </button>
            <span className="num min-w-[8.5rem] text-center">{month.format('MMMM BBBB')}</span>
            <button type="button" aria-label="เดือนถัดไป" onClick={() => go(month.add(1, 'month'))} className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <ChevronRight className="size-5" />
            </button>
          </span>
        }
        actions={actions}
      />

      {/* Month summary + jump to the next appointment */}
      <div className="num flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-3 text-sm text-slate-500">
        <span>เดือนนี้ {inMonth} นัด</span>
        {next && (
          <button
            type="button"
            onClick={() => {
              setMonth(dayjs(next.startAt).startOf('month'))
              setPicked(dayjs(next.startAt).format('YYYY-MM-DD'))
            }}
            className="text-brand-700 hover:underline dark:text-brand-300"
          >
            นัดถัดไป {dayjs(next.startAt).format('ddd D MMM')} {fmtTime(next.startAt)} น.
          </button>
        )}
        {noShows > 0 && <span className="text-rose-600 dark:text-rose-400">ไม่มาตามนัดทั้งหมด {noShows} ครั้ง</span>}
        {!month.isSame(today, 'month') && (
          <button type="button" onClick={() => go(today.startOf('month'))} className="ml-auto text-brand-700 hover:underline dark:text-brand-300">
            เดือนนี้
          </button>
        )}
      </div>

      <div key={month.format('YYYY-MM')} className="animate-fade-in p-3 sm:p-4">
        <div className="grid grid-cols-7 pb-1 text-center text-sm font-medium text-slate-500">
          {WEEKDAYS.map((w, i) => (
            <span key={w} className={cx(i === 6 && 'text-rose-400')}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const k = d.format('YYYY-MM-DD')
            const items = byDay.get(k) ?? []
            const out = !d.isSame(month, 'month')
            const isToday = d.isSame(today, 'day')
            const isPicked = picked === k
            return (
              <button
                key={k}
                type="button"
                disabled={!items.length}
                onClick={() => setPicked(isPicked ? null : k)}
                aria-label={`${d.format('D MMMM')} ${items.length ? `${items.length} นัด` : 'ไม่มีนัด'}`}
                aria-pressed={isPicked}
                className={cx(
                  'num flex min-h-[3.5rem] flex-col items-stretch rounded-lg border p-1 text-left transition-[background-color,border-color,transform] duration-150 sm:min-h-[5.25rem] sm:p-1.5',
                  items.length ? 'cursor-pointer active:scale-[0.97]' : 'cursor-default',
                  isPicked
                    ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600 dark:border-brand-400 dark:bg-brand-900/30 dark:ring-brand-400'
                    : items.length
                      ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                      : 'border-transparent',
                  out && 'opacity-40',
                )}
              >
                <span
                  className={cx(
                    'grid size-6 place-items-center self-start rounded-full text-sm',
                    isToday ? 'bg-brand-600 font-semibold text-white dark:bg-brand-500' : items.length ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-600',
                  )}
                >
                  {d.date()}
                </span>
                {items.length > 0 && (
                  <>
                    {/* phones: one dot per appointment */}
                    <span className="mt-auto flex flex-wrap gap-0.5 px-0.5 pb-0.5 sm:hidden">
                      {items.map((a) => (
                        <span key={a.id} className={cx('size-2 rounded-full', dotClass[a.status])} />
                      ))}
                    </span>
                    {/* larger screens: time chips */}
                    <span className="mt-1 hidden flex-col gap-0.5 sm:flex">
                      {items.slice(0, 2).map((a) => (
                        <span key={a.id} className={cx('truncate rounded px-1 text-[0.75rem] leading-5 font-medium', chipClass[a.status])}>
                          {fmtTime(a.startAt)}
                        </span>
                      ))}
                      {items.length > 2 && <span className="px-1 text-[0.75rem] text-slate-500">+{items.length - 2}</span>}
                    </span>
                  </>
                )}
              </button>
            )
          })}
        </div>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-slate-500">
          {(['PENDING', 'CONFIRMED', 'ARRIVED', 'NO_SHOW'] as const).map((st) => (
            <span key={st} className="inline-flex items-center gap-1.5">
              <span className={cx('size-2 rounded-full', dotClass[st])} />
              {appointmentStatusLabel[st]}
            </span>
          ))}
        </div>
      </div>

      {/* The picked day's appointments */}
      <div className="border-t border-slate-200 dark:border-slate-800">
        {picked ? (
          <div key={picked} className="animate-fade-in">
            <p className="px-4 pt-3 font-medium text-slate-900 dark:text-white">{dayjs(picked).format('dddd D MMMM BBBB')}</p>
            <AppointmentRows items={pickedItems} onOpen={onOpen} />
          </div>
        ) : (
          <p className="px-4 py-4 text-center text-sm text-slate-500">กดวันที่มีนัดเพื่อดูรายละเอียด</p>
        )}
      </div>
    </Card>
  )
}

function AppointmentRows({ items, onOpen }: { items: Appointment[]; onOpen: (a: Appointment) => void }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {items.map((a, i) => {
        const minutes = dayjs(a.endAt).diff(a.startAt, 'minute')
        return (
          <li key={a.id} style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }} className="animate-row-in">
            <button onClick={() => onOpen(a)} className="num flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
              {/* date block: month, day, Buddhist-era year (history spans years, e.g. ธ.ค. 2568 then พ.ย. 2569) */}
              <span className="w-14 shrink-0 rounded-md bg-slate-100 py-1 text-center leading-tight dark:bg-slate-800">
                <span className="block text-[0.75rem] text-slate-500">{dayjs(a.startAt).format('MMM')}</span>
                <span className="block text-lg font-semibold text-slate-900 dark:text-white">{dayjs(a.startAt).date()}</span>
                <span className="block text-[0.75rem] text-slate-500">{dayjs(a.startAt).format('BBBB')}</span>
              </span>
              <span className={cx('min-w-0 flex-1 leading-snug', a.status === 'CANCELLED' && 'opacity-60')}>
                <span className={cx('block font-medium text-slate-900 dark:text-slate-100', a.status === 'CANCELLED' && 'line-through')}>
                  {dayjs(a.startAt).format('dddd')} {fmtTime(a.startAt)}–{fmtTime(a.endAt)} น.
                  <span className="font-normal text-slate-500"> · {fmtDuration(minutes)}</span>
                </span>
                <span className="block truncate text-sm text-slate-500">
                  {[a.dentist.fullName, a.reason, a.cancelReason && `เหตุผลที่ยกเลิก: ${a.cancelReason}`].filter(Boolean).join(' · ')}
                </span>
                {/* phones: status on its own line so the time keeps the full width */}
                <span className="mt-0.5 block sm:hidden">
                  <Status tone={statusTone[a.status]}>{appointmentStatusLabel[a.status]}</Status>
                </span>
              </span>
              <span className="hidden shrink-0 sm:block">
                <Status tone={statusTone[a.status]}>{appointmentStatusLabel[a.status]}</Status>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// ─── การรักษา ───

export function TreatmentTab({ patient }: { patient: Patient }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const plans = usePatientPlans(patient.id)
  const visits = useVisits({ patientId: patient.id })
  const [creating, setCreating] = useState(false)
  const [recording, setRecording] = useState(false)
  const manage = can('ADMIN', 'DENTIST')
  const hasActive = plans.data?.some((p) => p.status === 'IN_TREATMENT' || p.status === 'RETAINER')

  if (plans.isLoading) return <Spinner />

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="แผนการรักษา"
          actions={
            manage &&
            !hasActive && (
              <Button variant="secondary" className="h-9 px-3 text-sm" onClick={() => setCreating(true)}>
                <FilePlus2 className="size-4" /> สร้างแผนการรักษา
              </Button>
            )
          }
        />
        {!plans.data?.length ? (
          <EmptyState title="ยังไม่มีแผนการรักษา" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {plans.data.map((p) => {
              const pct = p.totalPrice ? Math.round((p.progress.paid / p.totalPrice) * 100) : 0
              return (
                <li key={p.id}>
                  <button
                    disabled={!manage}
                    onClick={() => navigate(`/treatments/${p.id}`)}
                    className="num grid w-full gap-x-6 gap-y-2 px-4 py-3 text-left transition-colors enabled:hover:bg-slate-50 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center dark:enabled:hover:bg-slate-800/40"
                  >
                    <span className="min-w-0 leading-snug">
                      <span className="block truncate font-medium text-slate-900 dark:text-slate-100">
                        {planTypeLabel[p.type]}
                        {p.title && <span className="font-normal text-slate-500"> · {p.title}</span>}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 text-sm text-slate-500">
                        <Status tone={planStatusTone[p.status]}>{planStatusLabel[p.status]}</Status>
                        เริ่ม {fmtDate(p.startDate)} · {p.dentist.fullName}
                      </span>
                    </span>
                    <span className="leading-snug">
                      <span className="block text-sm text-slate-500">ราคา / ดาวน์</span>
                      <span className="block">
                        {fmtMoney(p.totalPrice)}
                        <span className="text-slate-500"> · ดาวน์ {downPercent(p.downPayment, p.totalPrice)}</span>
                      </span>
                    </span>
                    <span className="leading-snug">
                      <span className="flex justify-between text-sm text-slate-500">
                        <span>{p.installmentCount ? `ผ่อนแล้ว ${p.progress.paidInstallments}/${p.installmentCount} งวด` : 'ชำระเต็มจำนวน'}</span>
                        <span>{pct}%</span>
                      </span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <span className={cx('block h-full rounded-full', p.progress.overdueCount ? 'bg-rose-500' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
                      </span>
                    </span>
                    {manage && <ChevronRight className="hidden size-4 text-slate-400 sm:block" />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          title={`บันทึกการรักษา (${visits.data?.length ?? 0})`}
          actions={
            manage && (
              <Button className="h-9 px-3 text-sm" onClick={() => setRecording(true)}>
                <ClipboardPlus className="size-4" /> บันทึกการรักษา
              </Button>
            )
          }
        />
        <div className="p-4 sm:p-5">
          <VisitList visits={visits.data} loading={visits.isLoading} showPlan />
        </div>
      </Card>

      <PlanFormModal open={creating} onClose={() => setCreating(false)} patient={patient} onCreated={() => setCreating(false)} />
      <VisitFormModal open={recording} onClose={() => setRecording(false)} patient={patient} />
    </div>
  )
}
