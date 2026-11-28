import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { api } from '@/lib/api'
import { age, fmtPhone, planStatusLabel, planTypeLabel } from '@/lib/format'
import type { Paginated, Patient, PlanStatus } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Avatar, Button, Card, EmptyState, Input, PageHeader, Spinner, Status, Tag } from '@/components/ui'
import { PatientFormModal } from './PatientFormModal'

const planTone: Record<PlanStatus, 'blue' | 'green' | 'gray' | 'amber'> = {
  IN_TREATMENT: 'blue',
  RETAINER: 'amber',
  COMPLETED: 'green',
  CANCELLED: 'gray',
}

/** Rows appear one after another; capped so long lists don't keep the user waiting. */
const stagger = (i: number) => ({ animationDelay: `${Math.min(i, 10) * 30}ms` })

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function PatientsPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const query = useDebounced(q)
  const pageSize = 20

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['patients', query, page],
    queryFn: () => api.get<Paginated<Patient>>('/patients', { params: { q: query || undefined, page, pageSize } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  })
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1
  const from = data ? (page - 1) * pageSize + 1 : 0
  const to = data ? Math.min(page * pageSize, data.total) : 0

  return (
    <>
      <PageHeader
        title="คนไข้"
        meta={data && <span className="num">{data.total.toLocaleString()} ราย</span>}
        actions={
          can('ADMIN', 'STAFF') && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" /> ลงทะเบียนคนไข้ใหม่
            </Button>
          )
        }
      />

      <Card>
        <div className="border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative max-w-lg">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาด้วย HN ชื่อ-นามสกุล หรือเบอร์โทร"
              className="pl-9"
              aria-label="ค้นหาคนไข้"
            />
          </div>
        </div>

        {isLoading ? (
          <Spinner />
        ) : !data?.items.length ? (
          <EmptyState
            title={query ? `ไม่พบคนไข้ที่ตรงกับ “${query}”` : 'ยังไม่มีคนไข้ในระบบ'}
            hint={query ? 'ลองค้นหาด้วยเบอร์โทร หรือเลข HN' : undefined}
          />
        ) : (
          <div className={isFetching ? 'opacity-60 transition-opacity' : undefined}>
            {/* Desktop table */}
            <table className="hidden w-full md:table">
              <thead>
                <tr className="border-b border-slate-200 text-left text-sm text-slate-500 dark:border-slate-800">
                  <th className="px-4 py-2.5 font-medium">คนไข้</th>
                  <th className="px-4 py-2.5 font-medium">HN</th>
                  <th className="px-4 py-2.5 font-medium">อายุ</th>
                  <th className="px-4 py-2.5 font-medium">เบอร์โทร</th>
                  <th className="px-4 py-2.5 font-medium">แผนการรักษา</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.items.map((p, i) => {
                  const plan = p.plans?.[0]
                  return (
                    <tr key={p.id} onClick={() => navigate(`/patients/${p.id}`)} style={stagger(i)} className="animate-row-in cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <Avatar first={p.firstName} last={p.lastName} />
                          <div className="min-w-0">
                            <Link to={`/patients/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-slate-900 hover:text-brand-600 hover:underline dark:text-slate-100">
                              {p.firstName} {p.lastName}
                            </Link>
                            <div className="flex items-center gap-2 text-sm text-slate-500">
                              {p.nickname && <span>ชื่อเล่น {p.nickname}</span>}
                              {p.drugAllergies && <Tag tone="red">แพ้ยา</Tag>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-sm text-slate-600 dark:text-slate-400">{p.hn}</td>
                      <td className="num px-4 py-2.5">{age(p.birthDate)} ปี</td>
                      <td className="num px-4 py-2.5">{fmtPhone(p.phone)}</td>
                      <td className="px-4 py-2.5">
                        {plan ? (
                          <div className="leading-tight">
                            <Status tone={planTone[plan.status]}>{planStatusLabel[plan.status]}</Status>
                            <div className="mt-0.5 text-sm text-slate-500">{planTypeLabel[plan.type]}</div>
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400">ยังไม่มีแผน</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* Mobile list */}
            <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
              {data.items.map((p, i) => (
                <li key={p.id} style={stagger(i)} className="animate-row-in">
                  <Link to={`/patients/${p.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors active:bg-slate-100 dark:active:bg-slate-800">
                    <Avatar first={p.firstName} last={p.lastName} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{p.firstName} {p.lastName}</span>
                        <span className="font-mono text-xs text-slate-500">{p.hn}</span>
                      </div>
                      <div className="num mt-0.5 flex items-center gap-2 text-sm text-slate-500">
                        {fmtPhone(p.phone)} · {age(p.birthDate)} ปี
                        {p.drugAllergies && <Tag tone="red">แพ้ยา</Tag>}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-sm text-slate-500 dark:border-slate-800">
              <span className="num">
                แสดง {from}–{to} จาก {data.total.toLocaleString()} ราย
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <Button variant="ghost" className="h-8 px-2" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="หน้าก่อนหน้า">
                    <ChevronLeft className="size-4" />
                  </Button>
                  <span className="num px-1">
                    {page} / {totalPages}
                  </span>
                  <Button variant="ghost" className="h-8 px-2" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} aria-label="หน้าถัดไป">
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      <PatientFormModal open={creating} onClose={() => setCreating(false)} onSaved={(p) => navigate(`/patients/${p.id}`)} />
    </>
  )
}
