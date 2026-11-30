import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Pencil } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { appointmentStatusLabel, dayjs, fmtTime, planTypeLabel } from '@/lib/format'
import type { Visit } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Button, Field, Modal, Spinner, Status, Textarea, cx } from '@/components/ui'
import { toast } from '@/components/toast'
import { statusTone } from '../appointments/shared'
import { COMMON_PROCEDURES } from '../treatments/shared'
import { AttachmentGallery } from './Attachments'

/**
 * Read a treatment record, and — for the dentist who wrote it or an admin — correct its
 * procedures and notes. The server enforces the same rule.
 */
export function VisitViewModal({ visitId, onClose }: { visitId: number | null; onClose: () => void }) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const [editing, setEditing] = useState(false)
  const [procedures, setProcedures] = useState('')
  const [notes, setNotes] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const { data: v, isLoading } = useQuery({
    queryKey: ['visit', visitId],
    queryFn: () => api.get<Visit>(`/visits/${visitId}`).then((r) => r.data),
    enabled: !!visitId,
  })

  useEffect(() => {
    if (!visitId) return
    setEditing(false)
    setSubmitted(false)
  }, [visitId])

  const canEdit = !!v && (user?.role === 'ADMIN' || (user?.role === 'DENTIST' && user.id === v.dentist.id))
  const edited = !!v && dayjs(v.updatedAt).diff(v.createdAt, 'second') > 5

  const startEdit = () => {
    if (!v) return
    setProcedures(v.procedures)
    setNotes(v.notes ?? '')
    setSubmitted(false)
    setEditing(true)
  }

  const save = useMutation({
    mutationFn: () => api.patch<Visit>(`/visits/${visitId}`, { procedures: procedures.trim(), notes: notes.trim() }).then((r) => r.data),
    onSuccess: (updated) => {
      qc.setQueryData(['visit', visitId], updated)
      qc.invalidateQueries({ queryKey: ['visits'] })
      toast.success('บันทึกการแก้ไขแล้ว')
      setEditing(false)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const toggleProcedure = (p: string) =>
    setProcedures((cur) => {
      const parts = cur.split(/,\s*/).map((s) => s.trim()).filter(Boolean)
      return (parts.includes(p) ? parts.filter((x) => x !== p) : [...parts, p]).join(', ')
    })

  return (
    <Modal
      open={!!visitId}
      onClose={editing ? () => setEditing(false) : onClose}
      title={editing ? 'แก้ไขบันทึกการรักษา' : 'บันทึกการรักษา'}
      wide
      footer={
        editing ? (
          <>
            <Button variant="secondary" onClick={() => setEditing(false)}>ยกเลิกการแก้ไข</Button>
            <Button
              loading={save.isPending}
              onClick={() => {
                setSubmitted(true)
                if (procedures.trim()) save.mutate()
              }}
            >
              บันทึกการแก้ไข
            </Button>
          </>
        ) : (
          <>
            {canEdit && (
              <Button variant="secondary" onClick={startEdit}>
                <Pencil className="size-4" /> แก้ไข
              </Button>
            )}
            <Button onClick={onClose}>ปิด</Button>
          </>
        )
      }
    >
      {isLoading || !v ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          {/* Who / when */}
          <div className="num flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="font-semibold text-slate-900 dark:text-white">
              คุณ{v.patient.firstName} {v.patient.lastName}
              <span className="ml-2 font-mono text-sm font-normal text-slate-500">{v.patient.hn}</span>
            </p>
            <p className="text-sm text-slate-500">
              {dayjs(v.visitDate).format('dddd D MMMM BBBB · HH:mm')} น. · {v.dentist.fullName}
            </p>
          </div>
          {v.plan && <p className="text-sm text-slate-500">แผน: {planTypeLabel[v.plan.type]}{v.plan.title ? ` · ${v.plan.title}` : ''}</p>}

          {editing ? (
            <div className="animate-fade-in space-y-4">
              {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
              <Field label="หัตถการที่ทำ" required error={submitted && !procedures.trim() ? 'กรุณาระบุหัตถการ' : undefined}>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {COMMON_PROCEDURES.map((p) => {
                    const on = procedures.split(/,\s*/).map((s) => s.trim()).includes(p)
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleProcedure(p)}
                        className={cx(
                          'rounded-full border px-3 py-1 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-95',
                          on
                            ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-900/40 dark:text-brand-100'
                            : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                        )}
                      >
                        {on ? '✓ ' : '+ '}
                        {p}
                      </button>
                    )
                  })}
                </div>
                <Textarea rows={2} value={procedures} onChange={(e) => setProcedures(e.target.value)} maxLength={2000} aria-invalid={submitted && !procedures.trim()} />
              </Field>
              <Field label="หมายเหตุทันตแพทย์">
                <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} placeholder="ความคืบหน้า สิ่งที่ต้องติดตาม คำแนะนำคนไข้" />
              </Field>
            </div>
          ) : (
            <div className="animate-fade-in space-y-3">
              <section className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-sm text-slate-500">หัตถการที่ทำ</p>
                <p className="mt-0.5 text-slate-900 dark:text-slate-100">{v.procedures}</p>
              </section>
              <section className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-sm text-slate-500">หมายเหตุทันตแพทย์</p>
                <p className={cx('mt-0.5 whitespace-pre-line [overflow-wrap:anywhere]', v.notes ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400')}>
                  {v.notes || 'ไม่มีหมายเหตุ'}
                </p>
              </section>
              <AttachmentGallery visit={v} canEdit={canEdit} />
              {v.nextAppointment && (
                <p className="num inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-slate-100 px-3 py-1.5 text-sm dark:bg-slate-800">
                  <CalendarClock className="size-4 text-slate-500" />
                  นัดครั้งถัดไป {dayjs(v.nextAppointment.startAt).format('ddd D MMM BBBB')} {fmtTime(v.nextAppointment.startAt)}–{fmtTime(v.nextAppointment.endAt)} น.
                  <Status tone={statusTone[v.nextAppointment.status]}>{appointmentStatusLabel[v.nextAppointment.status]}</Status>
                </p>
              )}
              <p className="num text-[0.8rem] text-slate-400">
                บันทึกเมื่อ {dayjs(v.createdAt).format('D MMM BBBB HH:mm')} น.
                {edited && ` · แก้ไขล่าสุด ${dayjs(v.updatedAt).format('D MMM BBBB HH:mm')} น.`}
                {!canEdit && ' · แก้ไขได้เฉพาะทันตแพทย์ผู้บันทึกหรือผู้ดูแลระบบ'}
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
