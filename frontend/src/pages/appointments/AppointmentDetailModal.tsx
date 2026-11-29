import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Check, ChevronRight, ClipboardPlus, Phone, UserCheck, UserX, X } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { appointmentStatusLabel, dayjs, fmtPhone, fmtTime } from '@/lib/format'
import type { Appointment, AppointmentStatus } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Avatar, Button, Field, Modal, Status, Textarea } from '@/components/ui'
import { toast } from '@/components/toast'
import { VisitViewModal } from '../visits/VisitViewModal'
import { statusTone } from './shared'

const ACTION_MESSAGE: Partial<Record<AppointmentStatus, string>> = {
  CONFIRMED: 'ยืนยันนัดแล้ว',
  ARRIVED: 'บันทึกว่าคนไข้มาตามนัดแล้ว',
  NO_SHOW: 'บันทึกว่าคนไข้ไม่มาตามนัดแล้ว',
}

export function AppointmentDetailModal({
  appointment: a,
  onClose,
  onReschedule,
  onRecordVisit,
}: {
  appointment: Appointment | null
  onClose: () => void
  onReschedule: (a: Appointment) => void
  /** Dentists/admins record the visit straight from the appointment */
  onRecordVisit?: (a: Appointment) => void
}) {
  const qc = useQueryClient()
  const { can } = useAuth()
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [viewingVisit, setViewingVisit] = useState<number | null>(null)

  useEffect(() => {
    setCancelling(false)
    setReason('')
  }, [a?.id])

  const done = (msg: string) => {
    qc.invalidateQueries({ queryKey: ['appointments'] })
    toast.success(msg)
    onClose()
  }

  const setStatus = useMutation({
    mutationFn: (status: AppointmentStatus) => api.patch(`/appointments/${a!.id}/status`, { status }),
    onSuccess: (_, status) => done(ACTION_MESSAGE[status]!),
  })
  const cancel = useMutation({
    mutationFn: () => api.patch(`/appointments/${a!.id}/cancel`, { reason: reason.trim() }),
    onSuccess: () => done('ยกเลิกนัดแล้ว'),
  })

  const error = setStatus.error ?? cancel.error
  const manage = can('ADMIN', 'STAFF')
  const upcoming = a && (a.status === 'PENDING' || a.status === 'CONFIRMED')
  const started = a && !dayjs(a.startAt).isAfter(dayjs())

  return (
    <>
    {/* while the record is open on top, Esc / backdrop close only the record */}
    <Modal open={!!a} onClose={viewingVisit ? () => {} : onClose} title="รายละเอียดนัดหมาย">
      {a && (
        <div className="space-y-5">
          {error && <Alert>{errorMessage(error)}</Alert>}

          <div className="flex items-center gap-3">
            <Avatar first={a.patient.firstName} last={a.patient.lastName} size="lg" />
            <div className="min-w-0">
              <Link to={`/patients/${a.patient.id}`} className="text-lg font-semibold text-slate-900 hover:text-brand-600 hover:underline dark:text-white" onClick={onClose}>
                {a.patient.firstName} {a.patient.lastName}
                {a.patient.nickname && <span className="font-normal text-slate-500"> ({a.patient.nickname})</span>}
              </Link>
              <p className="num flex flex-wrap items-center gap-x-3 text-slate-600 dark:text-slate-400">
                <span className="font-mono text-sm">{a.patient.hn}</span>
                <a href={`tel:${a.patient.phone}`} className="inline-flex items-center gap-1 hover:text-brand-600">
                  <Phone className="size-3.5" /> {fmtPhone(a.patient.phone)}
                </a>
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[0.95rem] [&_dd]:[overflow-wrap:anywhere]">
            <dt className="text-slate-500">วันเวลา</dt>
            <dd className="num font-medium">
              {dayjs(a.startAt).format('dddd D MMMM BBBB')}
              <br />
              {fmtTime(a.startAt)}–{fmtTime(a.endAt)} น.
            </dd>
            <dt className="text-slate-500">ทันตแพทย์</dt>
            <dd>{a.dentist.fullName}</dd>
            <dt className="text-slate-500">สถานะ</dt>
            <dd><Status tone={statusTone[a.status]}>{appointmentStatusLabel[a.status]}</Status></dd>
            {(upcoming || !!a.notifications?.length) && (
              <>
                <dt className="text-slate-500">แจ้งเตือน</dt>
                <dd className="num">
                  {a.notifications?.length ? (
                    <span className="text-emerald-700 dark:text-emerald-400">
                      ส่ง {a.notifications.map((n) => (n.channel === 'EMAIL' ? 'อีเมล' : n.channel)).join(' และ')} แล้ว · {dayjs(a.notifications[0].sentAt).format('D MMM HH:mm')} น.
                    </span>
                  ) : (
                    <span className="text-slate-500">ยังไม่ได้ส่ง (ส่งอัตโนมัติเย็นวันก่อนนัด)</span>
                  )}
                </dd>
              </>
            )}
            {a.reason && (
              <>
                <dt className="text-slate-500">เหตุผลการนัด</dt>
                <dd>{a.reason}</dd>
              </>
            )}
            {a.note && (
              <>
                <dt className="text-slate-500">หมายเหตุ</dt>
                <dd className="whitespace-pre-line">{a.note}</dd>
              </>
            )}
            {a.cancelReason && (
              <>
                <dt className="text-slate-500">เหตุผลที่ยกเลิก</dt>
                <dd>{a.cancelReason}</dd>
              </>
            )}
          </dl>

          {a.visit ? (
            <button
              type="button"
              onClick={() => setViewingVisit(a.visit!.id)}
              className="flex w-full items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
            >
              <span className="inline-flex items-center gap-1.5">
                <ClipboardPlus className="size-4" /> บันทึกการรักษาของนัดนี้แล้ว
              </span>
              <span className="inline-flex items-center gap-1">
                ดู / แก้ไข <ChevronRight className="size-4" />
              </span>
            </button>
          ) : (
            can('ADMIN', 'DENTIST') &&
            onRecordVisit &&
            (upcoming || a.status === 'ARRIVED') &&
            !cancelling && (
              <Button className="w-full" onClick={() => onRecordVisit(a)}>
                <ClipboardPlus className="size-4" /> บันทึกการรักษา
              </Button>
            )
          )}

          {manage && upcoming && !cancelling && (
            <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                {a.status === 'PENDING' && (
                  <Button onClick={() => setStatus.mutate('CONFIRMED')} loading={setStatus.isPending && setStatus.variables === 'CONFIRMED'}>
                    <Check className="size-4" /> ยืนยันนัด
                  </Button>
                )}
                <Button
                  variant={a.status === 'PENDING' ? 'secondary' : 'primary'}
                  onClick={() => setStatus.mutate('ARRIVED')}
                  loading={setStatus.isPending && setStatus.variables === 'ARRIVED'}
                >
                  <UserCheck className="size-4" /> มาตามนัดแล้ว
                </Button>
                {started && (
                  <Button variant="secondary" onClick={() => setStatus.mutate('NO_SHOW')} loading={setStatus.isPending && setStatus.variables === 'NO_SHOW'}>
                    <UserX className="size-4" /> ไม่มาตามนัด
                  </Button>
                )}
                <Button variant="secondary" onClick={() => onReschedule(a)}>
                  <CalendarClock className="size-4" /> เลื่อนนัด
                </Button>
              </div>
              <button onClick={() => setCancelling(true)} className="w-full rounded-md py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:hover:bg-rose-950/50">
                ยกเลิกนัดหมายนี้
              </button>
            </div>
          )}

          {cancelling && (
            <div className="animate-fade-in space-y-3 rounded-md border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-900 dark:bg-rose-950/30">
              <Field label="เหตุผลที่ยกเลิก" required>
                <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น คนไข้ติดธุระ ขอเลื่อนไปเดือนหน้า" autoFocus maxLength={500} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setCancelling(false)}>ไม่ยกเลิก</Button>
                <Button variant="danger" disabled={!reason.trim()} loading={cancel.isPending} onClick={() => cancel.mutate()}>
                  <X className="size-4" /> ยืนยันการยกเลิก
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
    <VisitViewModal visitId={viewingVisit} onClose={() => setViewingVisit(null)} />
    </>
  )
}
