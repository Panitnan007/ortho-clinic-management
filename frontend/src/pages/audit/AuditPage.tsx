import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { api } from '@/lib/api'
import { dayjs, roleLabel } from '@/lib/format'
import type { Paginated, Role } from '@/lib/types'
import { Card, EmptyState, Input, PageHeader, Spinner, Tag, cx } from '@/components/ui'
import { Select } from '@/components/Select'

interface AuditRow {
  id: number
  createdAt: string
  username: string | null
  user: { fullName: string; role: Role } | null
  action: string
  label: string
  entityId: number | null
  detail: string | null
  status: number
  ip: string | null
}

/** Filter by kind of action (the API matches the action key's prefix) */
const CATEGORIES: { value: string; label: string }[] = [
  { value: '', label: 'ทุกรายการ' },
  { value: 'auth', label: 'เข้าสู่ระบบ' },
  { value: 'payment', label: 'รับชำระ / ใบเสร็จ' },
  { value: 'charge', label: 'ค่าใช้จ่ายเพิ่มเติม' },
  { value: 'appointment', label: 'นัดหมาย' },
  { value: 'patient', label: 'ข้อมูลคนไข้' },
  { value: 'plan', label: 'แผนการรักษา' },
  { value: 'visit', label: 'บันทึกการรักษา' },
  { value: 'attachment', label: 'ไฟล์แนบ' },
  { value: 'user', label: 'ผู้ใช้งานระบบ' },
  { value: 'reminder', label: 'แจ้งเตือนนัด' },
]

/** Cancellations and failed sign-ins stand out in red, money in green */
function toneOf(action: string): 'red' | 'green' | 'blue' | 'amber' | 'gray' {
  if (action.endsWith('.void') || action.endsWith('.cancel') || action.endsWith('_failed') || action.endsWith('.delete')) return 'red'
  if (action.startsWith('payment') || action.startsWith('charge')) return 'green'
  if (action.startsWith('auth')) return 'gray'
  if (action.startsWith('user')) return 'amber'
  return 'blue'
}

/** Where the changed record can be opened, when there's a page for it */
function linkOf(r: AuditRow): string | null {
  if (!r.entityId) return null
  const [kind] = r.action.split('.')
  if (kind === 'payment') return `/billing/receipts/${r.entityId}`
  if (kind === 'patient') return `/patients/${r.entityId}`
  if (kind === 'plan') return `/treatments/${r.entityId}`
  return null
}

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Who did what and when — read-only, admin only. */
export function AuditPage() {
  const [q, setQ] = useState('')
  const [action, setAction] = useState('')
  const [page, setPage] = useState(1)
  const query = useDebounced(q)
  const pageSize = 50

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['audit', query, action, page],
    queryFn: () => api.get<Paginated<AuditRow>>('/audit-logs', { params: { q: query || undefined, action: action || undefined, page, pageSize } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  })
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1

  return (
    <>
      <PageHeader title="ประวัติการใช้งาน" meta={data && <span className="num">{data.total.toLocaleString()} รายการ</span>} />

      <Card>
        <div className="flex flex-wrap gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative min-w-0 flex-1 basis-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขใบเสร็จ ชื่อคนไข้ HN หรือชื่อผู้ใช้"
              className="pl-9"
              aria-label="ค้นหาประวัติการใช้งาน"
            />
          </div>
          <div className="w-full sm:w-56">
            <Select
              value={action}
              onChange={(e) => {
                setAction(e.target.value)
                setPage(1)
              }}
              aria-label="ประเภทรายการ"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {isLoading ? (
          <Spinner />
        ) : !data?.items.length ? (
          <EmptyState title="ไม่พบรายการ" hint={query || action ? 'ลองเปลี่ยนคำค้นหรือประเภทรายการ' : undefined} />
        ) : (
          <ul className={cx('divide-y divide-slate-100 dark:divide-slate-800', isFetching && 'opacity-60 transition-opacity')}>
            {data.items.map((r) => {
              const link = linkOf(r)
              return (
                <li key={r.id} className="num grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[9.5rem_11rem_minmax(0,1fr)] sm:items-start">
                  <span className="text-sm text-slate-500">{dayjs(r.createdAt).format('D MMM BB HH:mm:ss')}</span>
                  <span className="min-w-0 leading-snug">
                    <span className="block truncate font-medium text-slate-900 dark:text-slate-100">{r.user?.fullName ?? r.username ?? 'ไม่ทราบผู้ใช้'}</span>
                    <span className="block truncate text-sm text-slate-500">
                      {r.user ? roleLabel[r.user.role] : r.username ? `พิมพ์ชื่อผู้ใช้ "${r.username}"` : ''}
                    </span>
                  </span>
                  <span className="min-w-0 leading-snug">
                    <Tag tone={toneOf(r.action)}>{r.label}</Tag>
                    {r.detail && (
                      <span className="mt-0.5 block text-[0.95rem] [overflow-wrap:anywhere] text-slate-700 dark:text-slate-300">
                        {link ? (
                          <Link to={link} className="hover:text-brand-600 hover:underline">
                            {r.detail}
                          </Link>
                        ) : (
                          r.detail
                        )}
                      </span>
                    )}
                    {r.ip && <span className="block text-xs text-slate-400">IP {r.ip}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        )}

        {data && data.total > pageSize && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-sm dark:border-slate-800">
            <span className="num text-slate-500">
              หน้า {page} / {totalPages}
            </span>
            <div className="flex gap-1">
              <button className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="หน้าก่อน">
                <ChevronLeft className="size-4" />
              </button>
              <button className="rounded p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} aria-label="หน้าถัดไป">
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </>
  )
}
