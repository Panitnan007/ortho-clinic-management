import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import type { AuthUser } from '@/lib/types'
import { errorMessage } from '@/lib/api'
import { canOpen, homeOf } from '@/lib/access'
import { Alert, Button, Field, Input, Logo } from '@/components/ui'

const DEMO_ACCOUNTS = [
  { username: 'admin', role: 'ผู้ดูแลระบบ', note: 'เห็นทุกเมนู' },
  { username: 'dentist1', role: 'ทันตแพทย์', note: 'บันทึกการรักษา' },
  { username: 'staff', role: 'เจ้าหน้าที่', note: 'นัดหมาย / รับชำระเงิน' },
  { username: 'patient1', role: 'คนไข้', note: 'พอร์ทัล: นัดและยอดค้างของตัวเอง' },
]

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Back to the page that asked for a login — unless this account's role can't open it (e.g. admin signed out
  // on /notifications and a dentist signs in): then that role's home (dashboard, or the patient portal).
  const target = (role: AuthUser['role']) => (from !== '/' && canOpen(from, role) ? from : homeOf(role))

  if (user) return <Navigate to={target(user.role)} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const signedIn = await login(username, password)
      navigate(target(signedIn.role), { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand panel (desktop) */}
      <aside className="hidden flex-col justify-between bg-brand-800 p-12 text-brand-50 lg:flex dark:bg-slate-900 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <Logo className="size-8 text-white" />
          <span className="text-xl font-semibold text-white">OrthoCare</span>
        </div>
        <div className="max-w-md">
          <p className="text-[2rem] leading-snug font-semibold text-white">ดูแลคนไข้จัดฟันตลอดการรักษา ตั้งแต่วันแรกจนถึงรีเทนเนอร์</p>
          <ul className="mt-6 space-y-2 text-brand-100 dark:text-slate-400">
            <li>· ตารางนัดหมายทันตแพทย์ ไม่มีนัดซ้อน</li>
            <li>· บันทึกการรักษาทุกครั้งที่มาพบ</li>
            <li>· ติดตามงวดผ่อนและยอดค้างชำระ</li>
          </ul>
        </div>
        <p className="text-sm text-brand-200 dark:text-slate-500">ระบบบริหารงานคลินิกทันตกรรมจัดฟัน</p>
      </aside>

      {/* Form */}
      <main className="flex items-center justify-center bg-white px-5 py-10 dark:bg-slate-950">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid size-10 place-items-center rounded-md bg-brand-600 text-white">
              <Logo className="size-6" />
            </span>
            <span className="text-xl font-semibold">OrthoCare</span>
          </div>

          <h1 className="text-[1.6rem] font-semibold text-slate-900 dark:text-white">เข้าสู่ระบบ</h1>
          <p className="mt-1 text-slate-500">สำหรับบุคลากรของคลินิก และคนไข้ที่มีบัญชีพอร์ทัล</p>

          <form onSubmit={onSubmit} className="mt-7 space-y-4">
            {error && <Alert>{error}</Alert>}
            <Field label="ชื่อผู้ใช้">
              <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
            </Field>
            <Field label="รหัสผ่าน">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </Field>
            <Button type="submit" className="h-11 w-full text-base" loading={submitting}>
              เข้าสู่ระบบ
            </Button>
          </form>

          <p className="mt-4 text-center text-sm text-slate-500">
            คนไข้ที่ได้รับรหัสจากคลินิก?{' '}
            <Link to="/activate" className="font-medium text-brand-700 hover:underline dark:text-brand-300">
              เปิดใช้งานบัญชี / ลืมรหัสผ่าน
            </Link>
          </p>

          <div className="mt-10">
            <p className="mb-2 text-sm font-medium text-slate-500">บัญชีทดสอบ · รหัสผ่าน <code className="font-mono text-slate-700 dark:text-slate-300">password123</code></p>
            <div className="divide-y divide-slate-200 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {DEMO_ACCOUNTS.map((a) => (
                <button
                  key={a.username}
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-900"
                  onClick={() => {
                    setUsername(a.username)
                    setPassword('password123')
                  }}
                >
                  <span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{a.role}</span>
                    <span className="ml-2 text-sm text-slate-500">{a.note}</span>
                  </span>
                  <code className="font-mono text-sm text-slate-500">{a.username}</code>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
