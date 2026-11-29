import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarPlus, ChevronRight, ClipboardPlus, FilePlus2 } from 'lucide-react'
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

  const now = dayjs()
  const upcoming = data.filter((a) => dayjs(a.endAt).isAfter(now) && (a.status === 'PENDING' || a.status === 'CONFIRMED')).sort((a, b) => a.startAt.localeCompare(b.startAt))
  const history = data.filter((a) => !upcoming.includes(a)).sort((a, b) => b.startAt.localeCompare(a.startAt))
  const noShows = data.filter((a) => a.status === 'NO_SHOW').length
  const selected = data.find((a) => a.id === selectedId) ?? null

  if (isLoading) return <Spinner />

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title={`นัดที่จะถึง (${upcoming.length})`}
          actions={
            <Button className="h-9 px-3 text-sm" onClick={() => setDraft({ patient })}>
              <CalendarPlus className="size-4" /> นัดหมายใหม่
            </Button>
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
