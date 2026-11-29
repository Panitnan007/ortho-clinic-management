import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertTriangle, Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { fmtDate, fmtMoney, planStatusLabel, planTypeLabel } from '@/lib/format'
import type { PlanStatus, TreatmentPlan } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Avatar, Button, Card, EmptyState, PageHeader, Spinner, Status, Tag, cx } from '@/components/ui'
import { PlanFormModal } from './PlanFormModal'
import { planStatusTone } from './shared'

const FILTERS: { key: PlanStatus | 'ALL'; label: string }[] = [
  { key: 'IN_TREATMENT', label: 'กำลังรักษา' },
  { key: 'RETAINER', label: 'ใส่รีเทนเนอร์' },
  { key: 'COMPLETED', label: 'เสร็จสิ้น' },
  { key: 'CANCELLED', label: 'ยกเลิก' },
  { key: 'ALL', label: 'ทั้งหมด' },
]

export function PlansPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<PlanStatus | 'ALL'>('IN_TREATMENT')
  const [creating, setCreating] = useState(false)

  const { data: plans, isLoading, isFetching } = useQuery({
    queryKey: ['plans', filter],
    queryFn: () => api.get<TreatmentPlan[]>('/treatment-plans', { params: { status: filter === 'ALL' ? undefined : filter } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader
        title="แผนการรักษา"
        meta={plans && <span className="num">{plans.length} แผน</span>}
        actions={
          can('ADMIN', 'DENTIST') && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" /> สร้างแผนการรักษา
            </Button>
          )
        }
      />

      <Card>
        <div role="tablist" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-slate-200 px-2 dark:border-slate-800">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cx(
                '-mb-px shrink-0 border-b-2 px-4 py-3 font-medium whitespace-nowrap transition-colors duration-200',
                filter === f.key ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <Spinner />
        ) : !plans?.length ? (
          <EmptyState title="ไม่มีแผนการรักษาในสถานะนี้" />
        ) : (
          <ul className={cx('divide-y divide-slate-100 dark:divide-slate-800', isFetching && 'opacity-60 transition-opacity')}>
            {plans.map((p, i) => {
              const monthly = p.installmentCount
              const pct = p.totalPrice ? Math.round((p.progress.paid / p.totalPrice) * 100) : 0
              return (
                <li key={p.id} style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} className="animate-row-in">
                  <button
                    onClick={() => navigate(`/treatments/${p.id}`)}
                    className="grid w-full gap-x-4 gap-y-2 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] sm:items-center dark:hover:bg-slate-800/40"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar first={p.patient.firstName} last={p.patient.lastName} />
                      <div className="min-w-0 leading-snug">
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {p.patient.firstName} {p.patient.lastName}
                          {p.patient.nickname && <span className="font-normal text-slate-500"> ({p.patient.nickname})</span>}
                        </p>
                        <p className="truncate text-sm text-slate-500">
                          <span className="font-mono">{p.patient.hn}</span> · {p.dentist.fullName}
                        </p>
                      </div>
                    </div>

                    <div className="min-w-0 leading-snug">
                      <p className="truncate">
                        {planTypeLabel[p.type]}
                        {p.title && <span className="text-slate-500"> · {p.title}</span>}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <Status tone={planStatusTone[p.status]}>{planStatusLabel[p.status]}</Status>
                        <span className="num text-sm text-slate-500">เริ่ม {fmtDate(p.startDate)}</span>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="num flex items-baseline justify-between gap-2 text-sm">
                        <span className="text-slate-600 dark:text-slate-400">
                          {monthly > 0 ? `ผ่อนแล้ว ${p.progress.paidInstallments}/${monthly} งวด` : 'ชำระเต็มจำนวน'}
                        </span>
                        <span className="font-medium">{pct}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
                        <div className={cx('h-full rounded-full', p.progress.overdueCount ? 'bg-rose-500' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="num mt-1 flex items-center gap-2 text-sm">
                        {p.progress.overdueCount > 0 ? (
                          <Tag tone="red">
                            <AlertTriangle className="size-3" /> ค้าง {p.progress.overdueCount} งวด · {fmtMoney(p.progress.overdueAmount)}
                          </Tag>
                        ) : p.progress.nextDue ? (
                          <span className="text-slate-500">
                            งวดถัดไป {fmtDate(p.progress.nextDue.dueDate)} · {fmtMoney(p.progress.nextDue.amount)}
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400">ชำระครบแล้ว</span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <PlanFormModal open={creating} onClose={() => setCreating(false)} onCreated={(p) => navigate(`/treatments/${p.id}`)} />
    </>
  )
}
