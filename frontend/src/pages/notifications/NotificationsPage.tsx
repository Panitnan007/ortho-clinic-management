import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing, Info, Mail, MessageSquareText, Send } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { dayjs, fmtDateTime, fmtPhone, fmtTime } from '@/lib/format'
import type { PatientRef } from '@/lib/types'
import { Alert, Button, Card, CardHeader, EmptyState, Field, PageHeader, Spinner, Tag, cx } from '@/components/ui'
import { DatePicker } from '@/components/DatePicker'
import { toast } from '@/components/toast'

interface NotificationRow {
  id: number
  appointmentId: number
  channel: 'SMS' | 'EMAIL' | 'LINE'
  recipient: string
  message: string
  sentAt: string
  appointment: { id: number; startAt: string; endAt: string; status: string; patient: PatientRef & { email: string | null }; dentist: { id: number; fullName: string } }
}

const CHANNEL: Record<string, { label: string; icon: typeof Mail; tone: 'blue' | 'green' }> = {
  SMS: { label: 'SMS', icon: MessageSquareText, tone: 'green' },
  EMAIL: { label: 'อีเมล', icon: Mail, tone: 'blue' },
  LINE: { label: 'LINE', icon: MessageSquareText, tone: 'green' },
}

/**
 * Appointment reminders (simulated). The front desk sends tomorrow's reminders with one click — the server also
 * does it automatically every evening — and sees exactly what each patient received.
 */
export function NotificationsPage() {
  const qc = useQueryClient()
  const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD')
  const [date, setDate] = useState(tomorrow)
  const [open, setOpen] = useState<number | null>(null)

  const preview = useQuery({
    queryKey: ['reminders', 'preview', date],
    queryFn: () => api.get<{ date: string; appointments: number; alreadySent: number }>('/notifications/reminders/preview', { params: { date } }).then((r) => r.data),
  })
  const list = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<NotificationRow[]>('/notifications').then((r) => r.data) })

  const run = useMutation({
    mutationFn: () => api.post<{ appointments: number; sent: number; skipped: number }>('/notifications/reminders/run', null, { params: { date } }).then((r) => r.data),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['reminders'] })
      qc.invalidateQueries({ queryKey: ['appointments'] })
      toast.success(r.sent ? `ส่งแจ้งเตือน ${r.sent} ข้อความ${r.skipped ? ` (ข้าม ${r.skipped} ที่ส่งไปแล้ว)` : ''}` : 'ทุกนัดได้รับแจ้งเตือนแล้ว ไม่มีข้อความใหม่')
    },
  })

  const p = preview.data
  const pending = p ? p.appointments - p.alreadySent : 0
  const dayLabel = date === tomorrow ? 'พรุ่งนี้' : dayjs(date).format('D MMM BBBB')

  return (
    <>
      <PageHeader title="แจ้งเตือนนัด" />

      <Alert tone="amber">
        <span className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            ระบบจำลอง: ข้อความถูกบันทึกไว้ที่นี่ (และใน log ของเซิร์ฟเวอร์) แทนการส่ง SMS / อีเมลจริง
            · เซิร์ฟเวอร์ส่งแจ้งเตือนนัดของวันถัดไปให้อัตโนมัติทุกวันหลัง 18:00 น. · นัดเดียวกันไม่ถูกเตือนซ้ำ
          </span>
        </span>
      </Alert>

      {/* Send */}
      <Card className="my-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-4">
          <Field label="นัดของวันที่" className="w-56">
            <DatePicker value={date} onChange={setDate} min={dayjs().format('YYYY-MM-DD')} format="ddd D MMM BBBB" aria-label="วันที่นัด" />
          </Field>
          <div className="num min-w-[12rem] flex-1 leading-snug">
            {preview.isLoading ? (
              <span className="text-slate-500">กำลังตรวจ…</span>
            ) : p && p.appointments === 0 ? (
              <span className="text-slate-500">ไม่มีนัดที่ต้องเตือนใน{dayLabel}</span>
            ) : (
              p && (
                <>
                  <p className="font-medium text-slate-900 dark:text-white">
                    นัด{dayLabel} {p.appointments} นัด
                  </p>
                  <p className="text-sm text-slate-500">
                    เตือนแล้ว {p.alreadySent} · ยังไม่ได้เตือน {pending}
                  </p>
                </>
              )
            )}
          </div>
          <Button loading={run.isPending} disabled={!p || pending === 0} onClick={() => run.mutate()}>
            <Send className="size-4" /> ส่งแจ้งเตือน{pending > 0 ? ` (${pending} นัด)` : ''}
          </Button>
        </div>
        {run.isError && <div className="mt-3"><Alert>{errorMessage(run.error)}</Alert></div>}
      </Card>

      {/* History */}
      <Card>
        <CardHeader title="ประวัติการแจ้งเตือน" actions={list.data && <span className="num text-sm text-slate-500">{list.data.length} ข้อความ</span>} />
        {list.isLoading ? (
          <Spinner />
        ) : !list.data?.length ? (
          <EmptyState title="ยังไม่มีการแจ้งเตือน" hint="กด “ส่งแจ้งเตือน” หรือรอรอบอัตโนมัติหลัง 18:00 น." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.data.map((n, i) => {
              const ch = CHANNEL[n.channel] ?? CHANNEL.SMS
              const Icon = ch.icon
              const a = n.appointment
              const expanded = open === n.id
              return (
                <li key={n.id} style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }} className="animate-row-in">
                  <button onClick={() => setOpen(expanded ? null : n.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <span className={cx('mt-0.5 grid size-9 shrink-0 place-items-center rounded-full', n.channel === 'EMAIL' ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300')}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          คุณ{a.patient.firstName} {a.patient.lastName}
                        </span>
                        <Tag tone={ch.tone}>{ch.label}</Tag>
                        <span className="num text-sm text-slate-500">ถึง {n.channel === 'SMS' ? fmtPhone(n.recipient) : n.recipient}</span>
                      </span>
                      <span className="num block text-sm text-slate-500">
                        นัด {dayjs(a.startAt).format('ddd D MMM')} {fmtTime(a.startAt)}–{fmtTime(a.endAt)} น. · {a.dentist.fullName} · ส่งเมื่อ {fmtDateTime(n.sentAt)}
                      </span>
                      {/* the message as the patient sees it */}
                      <span
                        className={cx(
                          'mt-2 block rounded-lg border px-3 py-2 text-[0.92rem] whitespace-pre-line text-slate-700 dark:text-slate-300',
                          n.channel === 'EMAIL' ? 'border-brand-100 bg-brand-50/40 dark:border-brand-900/60 dark:bg-brand-900/20' : 'border-emerald-100 bg-emerald-50/50 dark:border-emerald-500/20 dark:bg-emerald-500/5',
                          !expanded && 'line-clamp-2',
                        )}
                      >
                        {n.message}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <p className="mt-3 text-sm text-slate-500">
        <BellRing className="mr-1 inline size-4" />
        สถานะการแจ้งเตือนของแต่ละนัดดูได้จากหน้าต่างรายละเอียดนัดใน <Link to="/appointments" className="text-brand-700 hover:underline dark:text-brand-300">ตารางนัดหมาย</Link>
      </p>
    </>
  )
}
