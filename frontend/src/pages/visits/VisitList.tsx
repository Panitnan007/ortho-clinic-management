import { useState } from 'react'
import { CalendarClock, ChevronRight, FileText } from 'lucide-react'
import { appointmentStatusLabel, dayjs, fmtTime, planTypeLabel } from '@/lib/format'
import type { Visit } from '@/lib/types'
import { EmptyState, Spinner, Status } from '@/components/ui'
import { statusTone } from '../appointments/shared'
import { VisitViewModal } from './VisitViewModal'
import { attachmentUrl } from './attachmentFiles'

/** Treatment history as a vertical timeline, newest first. */
export function VisitList({ visits, loading, showPlan }: { visits: Visit[] | undefined; loading?: boolean; showPlan?: boolean }) {
  // Tapping an entry opens it for reading / editing
  const [open, setOpen] = useState<number | null>(null)
  if (loading) return <Spinner />
  if (!visits?.length) return <EmptyState title="ยังไม่มีบันทึกการรักษา" />

  return (
    <>
    <ol className="relative space-y-5 border-l-2 border-slate-200 pl-5 dark:border-slate-800">
      {visits.map((v, i) => (
        <li key={v.id} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }} className="relative animate-row-in">
          {/* timeline dot */}
          <span className="absolute top-1.5 -left-[1.6rem] size-3 rounded-full border-2 border-white bg-brand-600 dark:border-slate-900 dark:bg-brand-400" aria-hidden />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="num font-semibold text-slate-900 dark:text-white">{dayjs(v.visitDate).format('ddd D MMM BBBB · HH:mm')} น.</p>
            <p className="text-sm text-slate-500">
              {v.dentist.fullName}
              {showPlan && v.plan && ` · ${planTypeLabel[v.plan.type]}`}
            </p>
          </div>
          <button type="button" onClick={() => setOpen(v.id)} className="group mt-1 flex w-full items-start justify-between gap-2 rounded-md text-left text-slate-800 hover:text-brand-700 dark:text-slate-200 dark:hover:text-brand-300">
            <span>{v.procedures}</span>
            <span className="inline-flex shrink-0 items-center text-sm text-slate-400 group-hover:text-brand-600 dark:group-hover:text-brand-300">
              ดู / แก้ไข <ChevronRight className="size-4" />
            </span>
          </button>
          {v.notes && <p className="mt-1 text-[0.95rem] whitespace-pre-line text-slate-600 [overflow-wrap:anywhere] dark:text-slate-400">{v.notes}</p>}
          {/* Photos / X-rays at a glance; tap to open the record */}
          {v.attachments.length > 0 && (
            <button type="button" onClick={() => setOpen(v.id)} className="mt-2 flex items-center gap-1.5" aria-label={`ไฟล์แนบ ${v.attachments.length} ไฟล์`}>
              {v.attachments.slice(0, 4).map((a) =>
                a.mimeType.startsWith('image/') ? (
                  <img key={a.id} src={attachmentUrl(a.id)} alt={a.fileName} loading="lazy" className="size-12 rounded-md border border-slate-200 object-cover dark:border-slate-700" />
                ) : (
                  <span key={a.id} className="grid size-12 place-items-center rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                    <FileText className="size-5 text-slate-400" />
                  </span>
                ),
              )}
              {v.attachments.length > 4 && <span className="num text-sm text-slate-500">+{v.attachments.length - 4}</span>}
            </button>
          )}
          {v.nextAppointment && (
            <p className="num mt-2 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-slate-100 px-2.5 py-1 text-sm dark:bg-slate-800">
              <CalendarClock className="size-4 text-slate-500" />
              นัดครั้งถัดไป {dayjs(v.nextAppointment.startAt).format('ddd D MMM')} {fmtTime(v.nextAppointment.startAt)}–{fmtTime(v.nextAppointment.endAt)} น.
              <Status tone={statusTone[v.nextAppointment.status]}>{appointmentStatusLabel[v.nextAppointment.status]}</Status>
            </p>
          )}
        </li>
      ))}
    </ol>
    <VisitViewModal visitId={open} onClose={() => setOpen(null)} />
    </>
  )
}
