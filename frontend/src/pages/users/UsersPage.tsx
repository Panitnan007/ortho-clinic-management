import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, HeartHandshake, KeyRound, Pencil, Plus, Power, ShieldCheck, Stethoscope, UserRound } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { fmtDate, roleLabel } from '@/lib/format'
import type { PatientRef, Role } from '@/lib/types'
import { PatientPicker } from '@/components/PatientPicker'
import { useAuth } from '@/auth/AuthContext'
import { Alert, Avatar, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Spinner, Tag, cx } from '@/components/ui'
import { toast } from '@/components/toast'

interface UserRow {
  id: number
  username: string
  fullName: string
  role: Role
  isActive: boolean
  createdAt: string
  updatedAt: string
  /** PATIENT accounts: the patient whose portal it opens */
  patient: { id: number; hn: string; firstName: string; lastName: string } | null
}

/** What each role can do — shown when choosing one, so admins don't guess */
const ROLES: { key: Role; icon: typeof ShieldCheck; can: string }[] = [
  { key: 'ADMIN', icon: ShieldCheck, can: 'ทุกเมนู รวมถึงจัดการผู้ใช้' },
  { key: 'DENTIST', icon: Stethoscope, can: 'นัดหมาย แผนการรักษา บันทึกการรักษา' },
  { key: 'STAFF', icon: UserRound, can: 'คนไข้ นัดหมาย รับชำระเงิน' },
  { key: 'PATIENT', icon: HeartHandshake, can: 'พอร์ทัลคนไข้: ดูนัดและยอดค้างของตัวเอง' },
]
const roleTone: Record<Role, 'blue' | 'green' | 'amber' | 'gray'> = { ADMIN: 'blue', DENTIST: 'green', STAFF: 'amber', PATIENT: 'gray' }

export function UsersPage() {
  const { user: me } = useAuth()
  const qc = useQueryClient()
  const { data: users = [], isLoading } = useQuery({ queryKey: ['users'], queryFn: () => api.get<UserRow[]>('/users').then((r) => r.data) })
  const [editing, setEditing] = useState<UserRow | 'new' | null>(null)
  const [toggling, setToggling] = useState<UserRow | null>(null)

  const toggle = useMutation({
    mutationFn: (u: UserRow) => api.patch<UserRow>(`/users/${u.id}`, { isActive: !u.isActive }).then((r) => r.data),
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['dentists'] })
      toast.success(u.isActive ? `เปิดใช้งานบัญชี ${u.username} แล้ว` : `ปิดใช้งานบัญชี ${u.username} แล้ว`)
      setToggling(null)
    },
  })

  const counts = ROLES.map((r) => ({ ...r, n: users.filter((u) => u.role === r.key && u.isActive).length }))

  return (
    <>
      <PageHeader
        title="ผู้ใช้งานระบบ"
        meta={<span className="num">{users.filter((u) => u.isActive).length} บัญชีที่ใช้งาน</span>}
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> เพิ่มผู้ใช้
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {counts.map(({ key, icon: Icon, n, can }) => (
          <Card key={key} className="p-4">
            <p className="flex items-center gap-1.5 text-sm text-slate-500">
              <Icon className="hidden size-4 shrink-0 sm:block" /> {roleLabel[key]}
            </p>
            <p className="num mt-0.5 text-2xl font-semibold text-slate-900 dark:text-white">{n}</p>
            <p className="hidden text-sm text-slate-500 sm:block">{can}</p>
          </Card>
        ))}
      </div>

      <Card>
        {isLoading ? (
          <Spinner />
        ) : !users.length ? (
          <EmptyState title="ยังไม่มีผู้ใช้" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u, i) => {
              const self = u.id === me?.id
              return (
                <li key={u.id} style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} className={cx('flex animate-row-in flex-wrap items-center gap-3 px-4 py-3', !u.isActive && 'bg-slate-50/70 dark:bg-slate-950/40')}>
                  <span className={cx(!u.isActive && 'opacity-50 grayscale')}>
                    {/* initials from the name itself, not the title (ทพ. / ทพญ.) */}
                    <Avatar first={u.fullName.replace(/^(ทพญ?\.|นพ\.|นาง(สาว)?|นาย)\s*/, '').split(/\s+/)[0]} last={u.fullName.replace(/^(ทพญ?\.|นพ\.|นาง(สาว)?|นาย)\s*/, '').split(/\s+/)[1]} />
                  </span>
                  <div className={cx('min-w-[12rem] flex-1 leading-snug', !u.isActive && 'opacity-60')}>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {u.fullName}
                      {self && <span className="ml-1.5 text-sm font-normal text-brand-600 dark:text-brand-300">(คุณ)</span>}
                    </p>
                    <p className="num text-sm text-slate-500">
                      <span className="font-mono">{u.username}</span> · สร้างเมื่อ {fmtDate(u.createdAt)}
                    </p>
                    {u.patient && (
                      <p className="num text-sm text-slate-500">
                        พอร์ทัลของ {u.patient.firstName} {u.patient.lastName} <span className="font-mono">({u.patient.hn})</span>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Tag tone={roleTone[u.role]}>{roleLabel[u.role]}</Tag>
                    {u.isActive ? <Tag tone="green">ใช้งาน</Tag> : <Tag>ปิดใช้งาน</Tag>}
                  </div>
                  <div className="ml-auto flex gap-1.5">
                    <Button variant="secondary" className="h-9 px-3 text-sm" onClick={() => setEditing(u)}>
                      <Pencil className="size-4" /> แก้ไข
                    </Button>
                    {!self && (
                      <Button
                        variant="secondary"
                        className={cx('h-9 px-3 text-sm', u.isActive ? 'text-rose-600 hover:border-rose-300 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400')}
                        onClick={() => setToggling(u)}
                      >
                        <Power className="size-4" /> {u.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <UserFormModal user={editing} onClose={() => setEditing(null)} />

      {/* Confirm (de)activation */}
      <Modal
        open={!!toggling}
        onClose={() => setToggling(null)}
        title={toggling?.isActive ? 'ปิดใช้งานบัญชี' : 'เปิดใช้งานบัญชี'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setToggling(null)}>ยกเลิก</Button>
            <Button variant={toggling?.isActive ? 'danger' : 'primary'} loading={toggle.isPending} onClick={() => toggling && toggle.mutate(toggling)}>
              ยืนยัน
            </Button>
          </>
        }
      >
        {toggle.isError && <div className="mb-3"><Alert>{errorMessage(toggle.error)}</Alert></div>}
        {toggling?.isActive ? (
          <p>
            ปิดใช้งาน <b>{toggling.fullName}</b>? ผู้ใช้นี้จะเข้าสู่ระบบไม่ได้ และที่เปิดค้างไว้จะถูกออกจากระบบ
            ข้อมูลที่เคยบันทึกไว้ยังอยู่ครบ{toggling.role === 'DENTIST' && ' และจะไม่แสดงในรายชื่อทันตแพทย์ตอนนัดหมาย'}
          </p>
        ) : (
          <p>เปิดใช้งาน <b>{toggling?.fullName}</b> อีกครั้ง? ผู้ใช้จะเข้าสู่ระบบด้วยรหัสผ่านเดิมได้</p>
        )}
      </Modal>
    </>
  )
}

/** Create a user, or edit name / role / password of an existing one. */
function UserFormModal({ user, onClose }: { user: UserRow | 'new' | null; onClose: () => void }) {
  const qc = useQueryClient()
  const { user: me } = useAuth()
  const isNew = user === 'new'
  const existing = user && user !== 'new' ? user : null
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<Role>('STAFF')
  const [patient, setPatient] = useState<PatientRef | null>(null)
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [resetPw, setResetPw] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!user) return
    setUsername(existing?.username ?? '')
    setFullName(existing?.fullName ?? '')
    setRole(existing?.role ?? 'STAFF')
    setPatient(null)
    setPassword('')
    setShowPw(false)
    setResetPw(false)
    setSubmitted(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  const wantsPassword = isNew || resetPw
  const errors = {
    username: isNew && !/^[a-z0-9._-]{3,30}$/.test(username.trim().toLowerCase()) ? 'ใช้ a–z, 0–9, . _ - ความยาว 3–30 ตัวอักษร' : undefined,
    fullName: !fullName.trim() ? 'กรุณากรอกชื่อ-นามสกุล' : undefined,
    password: wantsPassword && password.length < 8 ? 'อย่างน้อย 8 ตัวอักษร' : undefined,
    patient: isNew && role === 'PATIENT' && !patient ? 'กรุณาเลือกคนไข้ที่จะเชื่อมกับบัญชีนี้' : undefined,
  }
  // An account stays a patient account or a staff account: switching between them isn't allowed
  const roleChoices = isNew ? ROLES : ROLES.filter((r) => (r.key === 'PATIENT') === (existing?.role === 'PATIENT'))
  const invalid = Object.values(errors).some(Boolean)
  const self = existing?.id === me?.id

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { fullName: fullName.trim(), role }
      if (wantsPassword) body.password = password
      if (isNew && role === 'PATIENT') body.patientId = patient?.id
      return isNew
        ? api.post<UserRow>('/users', { ...body, username: username.trim().toLowerCase() }).then((r) => r.data)
        : api.patch<UserRow>(`/users/${existing!.id}`, body).then((r) => r.data)
    },
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['dentists'] })
      toast.success(isNew ? `เพิ่มผู้ใช้ ${u.username} แล้ว` : resetPw ? `บันทึกและตั้งรหัสผ่านใหม่ให้ ${u.username} แล้ว` : `บันทึกข้อมูล ${u.username} แล้ว`)
      onClose()
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (!invalid) save.mutate()
  }

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title={isNew ? 'เพิ่มผู้ใช้' : `แก้ไขผู้ใช้ · ${existing?.username ?? ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button form="user-form" type="submit" loading={save.isPending}>{isNew ? 'เพิ่มผู้ใช้' : 'บันทึก'}</Button>
        </>
      }
    >
      <form id="user-form" onSubmit={onSubmit} className="space-y-4">
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}

        {isNew ? (
          <Field label="ชื่อผู้ใช้ (ใช้เข้าสู่ระบบ)" required error={submitted ? errors.username : undefined} hint={!submitted ? 'ภาษาอังกฤษตัวเล็ก ตัวเลข . _ -' : undefined}>
            <Input value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))} autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="เช่น dentist3" className="font-mono" aria-invalid={submitted && !!errors.username} />
          </Field>
        ) : (
          <p className="num text-sm text-slate-500">
            ชื่อผู้ใช้ <span className="font-mono text-slate-800 dark:text-slate-200">{existing?.username}</span> (เปลี่ยนไม่ได้)
          </p>
        )}

        <Field label="ชื่อ-นามสกุล" required error={submitted ? errors.fullName : undefined}>
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="เช่น ทพ. วิชัย ฟันดี" maxLength={100} aria-invalid={submitted && !!errors.fullName} />
        </Field>

        <Field label="บทบาท" required>
          <div className="grid gap-2 sm:grid-cols-2">
            {roleChoices.map(({ key, icon: Icon, can }) => (
              <button
                key={key}
                type="button"
                aria-pressed={role === key}
                disabled={self && key !== role}
                onClick={() => setRole(key)}
                className={cx(
                  'rounded-lg border p-3 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40',
                  role === key
                    ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600 dark:border-brand-400 dark:bg-brand-900/40 dark:ring-brand-400'
                    : 'border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800',
                )}
              >
                <span className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                  <Icon className="size-4" /> {roleLabel[key]}
                </span>
                <span className="mt-0.5 block text-sm text-slate-500">{can}</span>
              </button>
            ))}
          </div>
          {self && <p className="mt-1.5 text-sm text-slate-500">เปลี่ยนบทบาทของตัวเองไม่ได้ เพื่อกันไม่ให้ล็อกตัวเองออกจากระบบ</p>}
        </Field>

        {isNew && role === 'PATIENT' && (
          <Field label="คนไข้ที่ใช้บัญชีนี้" required error={submitted ? errors.patient : undefined} hint="คนไข้จะเห็นเฉพาะนัดหมายและยอดค้างชำระของตัวเอง">
            <PatientPicker
              value={patient}
              onChange={(p) => {
                setPatient(p)
                if (p && !fullName.trim()) setFullName(`${p.firstName} ${p.lastName}`)
              }}
              invalid={submitted && !!errors.patient}
            />
          </Field>
        )}

        {!isNew && !resetPw ? (
          <Button type="button" variant="secondary" onClick={() => setResetPw(true)}>
            <KeyRound className="size-4" /> ตั้งรหัสผ่านใหม่
          </Button>
        ) : (
          <Field label={isNew ? 'รหัสผ่าน' : 'รหัสผ่านใหม่'} required error={submitted ? errors.password : undefined} hint={!submitted ? 'อย่างน้อย 8 ตัวอักษร' : undefined}>
            <div className="relative">
              <Input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className="pr-11"
                aria-invalid={submitted && !!errors.password}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Field>
        )}
      </form>
    </Modal>
  )
}
