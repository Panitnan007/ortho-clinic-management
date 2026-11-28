import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Pencil } from 'lucide-react'
import { api } from '@/lib/api'
import { age, fmtDate, fmtPhone } from '@/lib/format'
import type { Patient } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Button, Card, EmptyState, PageHeader, Spinner, cx } from '@/components/ui'
import { PatientFormModal } from './PatientFormModal'

const TABS = [
  { key: 'appointments', label: 'นัดหมาย' },
  { key: 'treatment', label: 'การรักษา' },
  { key: 'billing', label: 'การเงิน' },
] as const
type TabKey = (typeof TABS)[number]['key']

const genderLabel: Record<string, string> = { M: 'ชาย', F: 'หญิง', OTHER: 'อื่น ๆ' }

/** One page for everything about a patient: profile, appointments, treatment and payments. */
export function PatientDetailPage() {
  const id = Number(useParams().id)
  const { can } = useAuth()
  const [editing, setEditing] = useState(false)
  const [tab, setTab] = useState<TabKey>('appointments')

  const { data: patient, isLoading, isError } = useQuery({
    queryKey: ['patient', id],
    queryFn: () => api.get<Patient>(`/patients/${id}`).then((r) => r.data),
  })

  if (isLoading) return <Spinner />
  if (isError || !patient) return <EmptyState title="ไม่พบข้อมูลคนไข้" action={<Link to="/patients" className="text-brand-600">กลับไปหน้ารายชื่อ</Link>} />

  return (
    <>
      <Link to="/patients" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600">
        <ArrowLeft className="size-4" /> รายชื่อคนไข้
      </Link>
      <PageHeader
        title={`${patient.firstName} ${patient.lastName}${patient.nickname ? ` (${patient.nickname})` : ''}`}
        subtitle={<span className="font-mono">{patient.hn}</span>}
        actions={
          can('ADMIN', 'STAFF') && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> แก้ไขข้อมูล
            </Button>
          )
        }
      />

      {patient.drugAllergies && (
        <div className="mb-4">
          <Alert>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="size-4" /> แพ้ยา:
            </span>{' '}
            {patient.drugAllergies}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h2 className="mb-3 font-semibold">ข้อมูลพื้นฐาน</h2>
          <dl className="space-y-2.5 text-sm">
            <Row label="วันเกิด" value={`${fmtDate(patient.birthDate)} (${age(patient.birthDate)} ปี)`} />
            <Row label="เพศ" value={patient.gender ? genderLabel[patient.gender] : '-'} />
            <Row label="เบอร์โทร" value={<a href={`tel:${patient.phone}`} className="text-brand-600">{fmtPhone(patient.phone)}</a>} />
            <Row label="อีเมล" value={patient.email ?? '-'} />
            <Row label="ที่อยู่" value={patient.address ?? '-'} />
            <Row label="แพ้ยา" value={patient.drugAllergies ?? 'ไม่มี'} />
            <Row label="หมายเหตุทางการแพทย์" value={patient.medicalNotes ?? '-'} />
            <Row label="ลงทะเบียนเมื่อ" value={fmtDate(patient.createdAt)} />
          </dl>
        </Card>

        <Card className="lg:col-span-2">
          <div role="tablist" className="flex border-b border-slate-200 px-2 dark:border-slate-800">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cx(
                  '-mb-px border-b-2 px-4 py-3 text-sm font-medium transition-colors',
                  tab === t.key ? 'border-brand-600 text-brand-700 dark:text-brand-100' : 'border-transparent text-slate-500 hover:text-slate-700',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="p-4">
            {/* Filled in on day 2: appointments, treatment plans + visits, billing summary */}
            <EmptyState title="ยังไม่มีข้อมูล" />
          </div>
        </Card>
      </div>

      <PatientFormModal open={editing} onClose={() => setEditing(false)} patient={patient} />
    </>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  )
}
