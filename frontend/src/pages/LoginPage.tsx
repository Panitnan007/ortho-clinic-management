import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { errorMessage } from '@/lib/api'
import { Alert, Button, Field, Input } from '@/components/ui'

const DEMO_ACCOUNTS = [
  { username: 'admin', label: 'Admin' },
  { username: 'dentist1', label: 'Dentist' },
  { username: 'staff', label: 'Staff' },
]

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(username, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-brand-50 to-slate-100 p-4 dark:from-slate-950 dark:to-slate-900">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-brand-600 text-2xl font-bold text-white">O</div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">OrthoCare</h1>
          <p className="text-sm text-slate-500">ระบบบริหารงานคลินิกจัดฟัน</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {error && <Alert>{error}</Alert>}
          <Field label="ชื่อผู้ใช้">
            <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required />
          </Field>
          <Field label="รหัสผ่าน">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </Field>
          <Button type="submit" className="w-full" loading={submitting}>
            เข้าสู่ระบบ
          </Button>
        </form>
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-slate-700">
          <p className="mb-2 font-medium">บัญชีทดสอบ (รหัสผ่าน: password123)</p>
          <div className="flex gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.username}
                type="button"
                className="flex-1 rounded-md border border-slate-200 px-2 py-1 hover:bg-white dark:border-slate-700 dark:hover:bg-slate-800"
                onClick={() => {
                  setUsername(a.username)
                  setPassword('password123')
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
