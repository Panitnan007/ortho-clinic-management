import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, ClipboardPlus, Wallet } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { dayjs, downPercent, fmtDate, fmtMoney, planStatusLabel, planTypeLabel } from '@/lib/format'
import type { PlanStatus, TreatmentPlan } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Avatar, Button, Card, CardHeader, EmptyState, Modal, Spinner, Status, Tag, cx } from '@/components/ui'
import { toast } from '@/components/toast'
import { VisitFormModal } from '../visits/VisitFormModal'
import { VisitList } from '../visits/VisitList'
import { installmentBadge, installmentLabel, planStatusTone, usePlan, useVisits } from './shared'
import { PaymentModal } from '../billing/PaymentModal'
import { usePatientBilling } from '../billing/shared'

/** Status changes offered from each status, with the confirmation copy. */
const ACTIONS: Record<PlanStatus, { to: PlanStatus; label: string; confirm: string; danger?: boolean }[]> = {
  IN_TREATMENT: [
    { to: 'RETAINER', label: 'เริ่มใส่รีเทนเนอร์', confirm: 'ถอดเครื่องมือจัดฟันแล้วและเริ่มระยะใส่รีเทนเนอร์?' },
    { to: 'COMPLETED', label: 'จบการรักษา', confirm: 'ปิดแผนการรักษานี้เป็น “เสร็จสิ้น”? เปลี่ยนกลับไม่ได้' },
    { to: 'CANCELLED', label: 'ยกเลิกแผน', confirm: 'ยกเลิกแผนการรักษานี้? งวดที่ยังไม่ชำระจะไม่ถูกเรียกเก็บ และเปลี่ยนกลับไม่ได้', danger: true },
  ],
  RETAINER: [
    { to: 'COMPLETED', label: 'จบการรักษา', confirm: 'ปิดแผนการรักษานี้เป็น “เสร็จสิ้น”? เปลี่ยนกลับไม่ได้' },
    { to: 'CANCELLED', label: 'ยกเลิกแผน', confirm: 'ยกเลิกแผนการรักษานี้? งวดที่ยังไม่ชำระจะไม่ถูกเรียกเก็บ และเปลี่ยนกลับไม่ได้', danger: true },
  ],
  COMPLETED: [],
  CANCELLED: [],
}

export function PlanDetailPage() {
  const id = Number(useParams().id)
  const { can } = useAuth()
  const qc = useQueryClient()
  const { data: plan, isLoading, isError } = usePlan(id)
  const visits = useVisits({ planId: id })
  const [confirm, setConfirm] = useState<(typeof ACTIONS)[PlanStatus][number] | null>(null)
  const [recording, setRecording] = useState(false)
  const [paying, setPaying] = useState(false)
  const navigate = useNavigate()
  const cashier = can('ADMIN', 'STAFF')
  // Billing data (balance across all the patient's plans and charges) feeds the payment form
  const billing = usePatientBilling(cashier ? plan?.patient.id : undefined)
  const today = dayjs().format('YYYY-MM-DD')

  const changeStatus = useMutation({
    mutationFn: (status: PlanStatus) => api.patch<TreatmentPlan>(`/treatment-plans/${id}/status`, { status }).then((r) => r.data),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['plan', id] })
      qc.invalidateQueries({ queryKey: ['plans'] })
      toast.success(`เปลี่ยนสถานะเป็น “${planStatusLabel[p.status]}” แล้ว`)
      setConfirm(null)
    },
  })

  if (isLoading) return <Spinner />
  if (isError || !plan) return <EmptyState title="ไม่พบแผนการรักษา" action={<Link to="/treatments" className="text-brand-600 hover:underline">กลับไปหน้าแผนการรักษา</Link>} />

  const p = plan.progress
  const pct = plan.totalPrice ? Math.round((p.paid / plan.totalPrice) * 100) : 0
  const manage = can('ADMIN', 'DENTIST')
  const active = plan.status === 'IN_TREATMENT' || plan.status === 'RETAINER'

  return (
    <>
      <Link to="/treatments" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600">
        <ArrowLeft className="size-4" /> แผนการรักษา
      </Link>

      {/* Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[1.6rem] leading-tight font-semibold text-slate-900 dark:text-white">
              {planTypeLabel[plan.type]}
              {plan.title && <span className="font-normal text-slate-500"> · {plan.title}</span>}
            </h1>
            <Status tone={planStatusTone[plan.status]}>{planStatusLabel[plan.status]}</Status>
          </div>
          <Link to={`/patients/${plan.patient.id}`} className="mt-2 inline-flex items-center gap-2.5 rounded-md py-1 pr-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Avatar first={plan.patient.firstName} last={plan.patient.lastName} />
            <span className="leading-tight">
              <span className="block font-medium text-slate-900 dark:text-slate-100">
                {plan.patient.firstName} {plan.patient.lastName}
                {plan.patient.nickname && <span className="font-normal text-slate-500"> ({plan.patient.nickname})</span>}
              </span>
              <span className="num text-sm text-slate-500">
                <span className="font-mono">{plan.patient.hn}</span> · {plan.dentist.fullName} · เริ่ม {fmtDate(plan.startDate)} · ประมาณ {plan.estimatedMonths} เดือน
              </span>
            </span>
          </Link>
        </div>
        {(manage || cashier) && (
          <div className="flex flex-wrap gap-2">
            {cashier && billing.data && billing.data.summary.outstanding > 0 && (
              <Button onClick={() => setPaying(true)}>
                <Wallet className="size-4" /> รับชำระเงิน
              </Button>
            )}
            {manage && active && (
              <Button variant={cashier ? 'secondary' : 'primary'} onClick={() => setRecording(true)}>
                <ClipboardPlus className="size-4" /> บันทึกการรักษา
              </Button>
            )}
            {manage && ACTIONS[plan.status].map((a) => (
              <Button key={a.to} variant="secondary" className={cx(a.danger && 'text-rose-600 hover:border-rose-300 dark:text-rose-400')} onClick={() => setConfirm(a)}>
                {a.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* Money summary */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label="ราคารวม" value={fmtMoney(plan.totalPrice)} sub={plan.installmentCount ? `ดาวน์ ${downPercent(plan.downPayment, plan.totalPrice)} · ${fmtMoney(plan.downPayment)} · ผ่อน ${plan.installmentCount} งวด` : 'ชำระเต็มจำนวน'} />
        <SummaryCard label="ชำระแล้ว" value={fmtMoney(p.paid)} sub={`${pct}%`}>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
            <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
        </SummaryCard>
        <SummaryCard label="คงเหลือ" value={fmtMoney(p.outstanding)} sub={p.nextDue ? `งวดถัดไป ${fmtDate(p.nextDue.dueDate)}` : p.outstanding ? undefined : 'ชำระครบแล้ว'} />
        <SummaryCard
          label="เกินกำหนด"
          value={fmtMoney(p.overdueAmount)}
          sub={p.overdueCount ? `${p.overdueCount} งวด` : 'ไม่มี'}
          tone={p.overdueCount ? 'red' : undefined}
        />
      </div>

      {/* grid-cols-1 = minmax(0,1fr): without it the wide table stretches the column past the phone screen */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* Installments */}
        <Card className="self-start">
          <CardHeader title="ตารางผ่อนชำระ" actions={p.overdueCount > 0 && <Tag tone="red"><AlertTriangle className="size-3" /> ค้าง {p.overdueCount} งวด</Tag>} />
          <div className="overflow-x-auto">
            <table className="num w-full text-[0.95rem]">
              <thead>
                <tr className="border-b border-slate-200 text-left text-sm text-slate-500 dark:border-slate-800">
                  <th className="px-4 py-2 font-medium">งวด</th>
                  <th className="hidden px-4 py-2 font-medium sm:table-cell">ครบกำหนด</th>
                  <th className="px-4 py-2 text-right font-medium">ยอด</th>
                  <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">ชำระแล้ว</th>
                  <th className="px-4 py-2 font-medium">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {plan.installments?.map((i) => (
                  <tr key={i.id} className={cx(i.state === 'OVERDUE' && 'bg-rose-50/60 dark:bg-rose-500/10')}>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {installmentLabel(i.seq)}
                      {/* phones: due date under the label instead of its own column, so the table fits without scrolling */}
                      <div className="text-sm text-slate-500 sm:hidden">{fmtDate(i.dueDate)}</div>
                    </td>
                    <td className="hidden px-4 py-2 whitespace-nowrap sm:table-cell">{fmtDate(i.dueDate)}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">{fmtMoney(i.amount)}</td>
                    <td className="hidden px-4 py-2 text-right whitespace-nowrap text-slate-500 sm:table-cell">{i.paid ? fmtMoney(i.paid) : '-'}</td>
                    <td className="px-4 py-2">
                      {(() => {
                        const b = installmentBadge(i, today)
                        return <Tag tone={b.tone}>{b.label}</Tag>
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Visits */}
        <Card className="self-start">
          <CardHeader
            title="บันทึกการรักษา"
            actions={<span className="num text-sm text-slate-500">{visits.data?.length ?? 0} ครั้ง</span>}
          />
          <div className="p-4 sm:p-5">
            <VisitList visits={visits.data} loading={visits.isLoading} />
          </div>
        </Card>
      </div>

      {/* Confirm status change */}
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.label ?? ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>ไม่ใช่</Button>
            <Button variant={confirm?.danger ? 'danger' : 'primary'} loading={changeStatus.isPending} onClick={() => confirm && changeStatus.mutate(confirm.to)}>
              ยืนยัน
            </Button>
          </>
        }
      >
        {changeStatus.isError && <div className="mb-3"><Alert>{errorMessage(changeStatus.error)}</Alert></div>}
        <p>{confirm?.confirm}</p>
      </Modal>

      {billing.data && (
        <PaymentModal open={paying} onClose={() => setPaying(false)} billing={billing.data} onPaid={(r) => navigate(`/billing/receipts/${r.id}`)} />
      )}
      <VisitFormModal open={recording} onClose={() => setRecording(false)} patient={plan.patient} planId={plan.id} />
    </>
  )
}

function SummaryCard({ label, value, sub, tone, children }: { label: string; value: string; sub?: string; tone?: 'red'; children?: React.ReactNode }) {
  return (
    <Card className={cx('p-4', tone === 'red' && 'border-rose-300 dark:border-rose-500/50')}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className={cx('num mt-0.5 text-xl font-semibold', tone === 'red' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')}>{value}</p>
      {sub && <p className="num text-sm text-slate-500">{sub}</p>}
      {children}
    </Card>
  )
}
