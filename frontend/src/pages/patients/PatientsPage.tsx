import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertTriangle, Plus, Search } from 'lucide-react'
import { api } from '@/lib/api'
import { age, fmtPhone, planStatusLabel, planTypeLabel } from '@/lib/format'
import type { Paginated, Patient } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Badge, Button, Card, EmptyState, Input, PageHeader, Spinner } from '@/components/ui'
import { PatientFormModal } from './PatientFormModal'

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

  return (
    <>
      <PageHeader
        title="คนไข้"
        subtitle={data ? `ทั้งหมด ${data.total.toLocaleString()} คน` : undefined}
        actions={
          can('ADMIN', 'STAFF') && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" /> ลงทะเบียนคนไข้
            </Button>
          )
        }
      />

      <Card>
        <div className="border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาด้วย HN, ชื่อ-นามสกุล หรือเบอร์โทร"
              className="pl-9"
              aria-label="ค้นหาคนไข้"
            />
          </div>
        </div>

        {isLoading ? (
          <Spinner />
        ) : !data?.items.length ? (
          <EmptyState title={query ? 'ไม่พบคนไข้ที่ค้นหา' : 'ยังไม่มีคนไข้'} hint={query ? 'ลองค้นหาด้วยคำอื่น เช่น เบอร์โทรหรือ HN' : undefined} />
        ) : (
          <div className={isFetching ? 'opacity-60 transition-opacity' : ''}>
            {/* Desktop table */}
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-slate-50 text-left text-xs font-medium tracking-wide text-slate-500 uppercase dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-2.5">HN</th>
                  <th className="px-4 py-2.5">ชื่อ-นามสกุล</th>
                  <th className="px-4 py-2.5">อายุ</th>
                  <th className="px-4 py-2.5">เบอร์โทร</th>
                  <th className="px-4 py-2.5">แผนการรักษา</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.items.map((p) => (
                  <tr key={p.id} onClick={() => navigate(`/patients/${p.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.hn}</td>
                    <td className="px-4 py-3">
                      <Link to={`/patients/${p.id}`} className="font-medium text-slate-900 hover:text-brand-600 dark:text-white" onClick={(e) => e.stopPropagation()}>
                        {p.firstName} {p.lastName}
                      </Link>
                      {p.nickname && <span className="ml-1.5 text-slate-500">({p.nickname})</span>}
                      {p.drugAllergies && (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs text-rose-600" title={`แพ้ยา: ${p.drugAllergies}`}>
                          <AlertTriangle className="size-3.5" /> แพ้ยา
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{age(p.birthDate)} ปี</td>
                    <td className="px-4 py-3">{fmtPhone(p.phone)}</td>
                    <td className="px-4 py-3">
                      {p.plans?.length ? (
                        <Badge tone="teal">
                          {planTypeLabel[p.plans[0].type]} · {planStatusLabel[p.plans[0].status]}
                        </Badge>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile cards */}
            <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
              {data.items.map((p) => (
                <li key={p.id}>
                  <Link to={`/patients/${p.id}`} className="block px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{p.firstName} {p.lastName}</span>
                      <span className="font-mono text-xs text-slate-500">{p.hn}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                      {fmtPhone(p.phone)} · {age(p.birthDate)} ปี
                      {p.drugAllergies && <Badge tone="red">แพ้ยา</Badge>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
                <span className="text-slate-500">หน้า {page} / {totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>ก่อนหน้า</Button>
                  <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>ถัดไป</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      <PatientFormModal open={creating} onClose={() => setCreating(false)} onSaved={(p) => navigate(`/patients/${p.id}`)} />
    </>
  )
}
