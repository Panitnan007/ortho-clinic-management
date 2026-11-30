import { useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, KeyRound, Pencil, Phone, ShieldAlert } from 'lucide-react'
import { api } from '@/lib/api'
import { age, fmtDate, fmtPhone } from '@/lib/format'
import type { Patient } from '@/lib/types'
import { useAuth } from '@/auth/AuthContext'
import { Avatar, Button, Card, CardHeader, EmptyState, Spinner, cx } from '@/components/ui'
import { PatientFormModal } from './PatientFormModal'
import { PortalAccountModal } from './PortalAccountModal'
import { AppointmentsTab, TreatmentTab, usePatientAppointments } from './PatientTabs'
import { PatientBillingPanel } from '../billing/PatientBillingPanel'
import { usePatientBilling } from '../billing/shared'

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
  const [portal, setPortal] = useState(false)
  // The tab lives in the URL (?tab=billing) so it survives refresh and can be linked to
  const [params, setParams] = useSearchParams()
  const tab: TabKey = TABS.some((t) => t.key === params.get('tab')) ? (params.get('tab') as TabKey) : 'appointments'
  const setTab = (t: TabKey) => setParams(t === 'appointments' ? {} : { tab: t }, { replace: true })
  // Small counters on the tabs
  const appts = usePatientAppointments(id)
  const billing = usePatientBilling(id)
  const upcoming = appts.data?.filter((a) => (a.status === 'PENDING' || a.status === 'CONFIRMED') && new Date(a.endAt) > new Date()).length ?? 0
  const overdue = billing.data?.summary.overdueCount ?? 0

  const { data: patient, isLoading, isError } = useQuery({
    queryKey: ['patient', id],
    queryFn: () => api.get<Patient>(`/patients/${id}`).then((r) => r.data),
  })

  if (isLoading) return <Spinner />
  if (isError || !patient)
    return (
      <EmptyState
        title="ไม่พบข้อมูลคนไข้"
        action={
          <Link to="/patients" className="text-brand-600 hover:underline">
            กลับไปหน้ารายชื่อคนไข้
          </Link>
        }
      />
    )

  return (
    <>
      <Link to="/patients" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600">
        <ArrowLeft className="size-4" /> รายชื่อคนไข้
      </Link>

      {/* Identity header */}
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Avatar first={patient.firstName} last={patient.lastName} size="lg" />
        {/* min-w-[60%] keeps the name on one line on phones; the edit button wraps to its own row */}
        <div className="min-w-[60%] flex-1">
          <h1 className="text-[1.6rem] leading-tight font-semibold text-slate-900 dark:text-white">
            {patient.firstName} {patient.lastName}
            {patient.nickname && <span className="ml-2 text-lg font-normal text-slate-500">({patient.nickname})</span>}
          </h1>
          <div className="num mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-400">
            <span className="font-mono text-sm">{patient.hn}</span>
            <span>อายุ {age(patient.birthDate)} ปี</span>
            <a href={`tel:${patient.phone}`} className="inline-flex items-center gap-1 hover:text-brand-600">
              <Phone className="size-3.5" />
              {fmtPhone(patient.phone)}
            </a>
          </div>
        </div>
        {can('ADMIN', 'STAFF') && (
          <div className="flex w-full gap-2 sm:w-auto">
            <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => setPortal(true)}>
              <KeyRound className="size-4" /> บัญชีพอร์ทัล
            </Button>
            <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> แก้ไขข้อมูล
            </Button>
          </div>
        )}
      </div>

      {/* Allergy warning: the one thing a dentist must never miss */}
      {patient.drugAllergies && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-md border-l-4 border-rose-600 bg-rose-50 px-4 py-3 dark:bg-rose-950/50">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="font-semibold text-rose-800 dark:text-rose-300">แพ้ยา</p>
            <p className="text-rose-800 dark:text-rose-200">{patient.drugAllergies}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader title="ข้อมูลพื้นฐาน" />
          <dl className="divide-y divide-slate-100 text-[0.95rem] dark:divide-slate-800">
            <Row label="วันเกิด" value={fmtDate(patient.birthDate)} />
            <Row label="เพศ" value={patient.gender ? genderLabel[patient.gender] : '-'} />
            <Row label="อีเมล" value={patient.email ?? '-'} />
            <Row label="ที่อยู่" value={patient.address ?? '-'} />
            <Row label="แพ้ยา" value={patient.drugAllergies ?? 'ไม่มีประวัติ'} />
            <Row label="โรคประจำตัว" value={patient.medicalNotes ?? '-'} />
            <Row label="ลงทะเบียน" value={fmtDate(patient.createdAt)} />
          </dl>
        </Card>

        <div className="min-w-0 space-y-4">
        <Card>
          <div role="tablist" className="no-scrollbar flex gap-1 overflow-x-auto px-2">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cx(
                  'inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 font-medium whitespace-nowrap transition-colors duration-200',
                  tab === t.key
                    ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300',
                )}
              >
                {t.label}
                {t.key === 'appointments' && upcoming > 0 && <Badge>{upcoming}</Badge>}
                {t.key === 'billing' && overdue > 0 && <Badge red>ค้าง {overdue}</Badge>}
              </button>
            ))}
          </div>
        </Card>
          <div key={tab} className="animate-fade-in">
            {tab === 'appointments' && <AppointmentsTab patient={patient} />}
            {tab === 'treatment' && <TreatmentTab patient={patient} />}
            {tab === 'billing' && <PatientBillingPanel patientId={patient.id} />}
          </div>
        </div>
      </div>

      <PatientFormModal open={editing} onClose={() => setEditing(false)} patient={patient} />
      <PortalAccountModal open={portal} onClose={() => setPortal(false)} patient={patient} />
    </>
  )
}

function Badge({ children, red }: { children: ReactNode; red?: boolean }) {
  return (
    <span
      className={cx(
        'num rounded-full px-2 text-xs leading-5 font-medium',
        red ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-brand-100 text-brand-800 dark:bg-brand-900/60 dark:text-brand-100',
      )}
    >
      {children}
    </span>
  )
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 px-4 py-2.5">
      <dt className="text-slate-500">{label}</dt>
      {/* anywhere: long e-mails / addresses without spaces wrap instead of spilling out of the card */}
      <dd className="text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">{value}</dd>
    </div>
  )
}
