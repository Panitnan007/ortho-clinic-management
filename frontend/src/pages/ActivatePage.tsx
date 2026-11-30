import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/auth/AuthContext'
import type { AuthUser } from '@/lib/types'
import { Alert, Button, Field, Input, Logo } from '@/components/ui'

/**
 * Patient portal activation, two steps:
 * 1. HN + the 6-digit code from the clinic → checked (wrong codes count; 5 cancel it)
 * 2. choose a username (new account) and a password → signed in, straight to the portal.
 * The same page sets a new password for a patient who forgot it (the clinic issues a new code).
 */
export function ActivatePage() {
  const navigate = useNavigate()
  const { signedIn } = useAuth()
  const [hn, setHn] = useState('')
  const [code, setCode] = useState('')
  const [checked, setChecked] = useState<{ firstName: string; existingUsername: string | null } | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onCheck(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!hn.trim() || !/^\d{6}$/.test(code)) return setError('กรอก HN และรหัสเปิดใช้งาน 6 หลักให้ครบ')
    setBusy(true)
    try {
      const { data } = await api.post<{ firstName: string; existingUsername: string | null }>('/auth/activate/check', { hn: hn.trim(), code })
      setChecked(data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onActivate(e: FormEvent) {
    e.preventDefault()
    setError('')
    const isNew = !checked?.existingUsername
    if (isNew && !/^[a-z0-9._-]{3,30}$/.test(username.trim().toLowerCase())) return setError('ชื่อผู้ใช้ใช้ a–z, 0–9, . _ - ความยาว 3–30 ตัวอักษร')
    if (password.length < 8) return setError('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร')
    if (password !== confirm) return setError('ยืนยันรหัสผ่านไม่ตรงกัน')
    setBusy(true)
    try {
      const { data } = await api.post<{ user: AuthUser }>('/auth/activate', { hn: hn.trim(), code, username: isNew ? username.trim().toLowerCase() : undefined, password })
      signedIn(data.user)
      navigate('/portal', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-5 py-10 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-md bg-brand-600 text-white">
            <Logo className="size-6" />
          </span>
          <span className="text-xl font-semibold">OrthoCare</span>
        </div>
        <h1 className="text-[1.5rem] font-semibold text-slate-900 dark:text-white">{checked?.existingUsername ? 'ตั้งรหัสผ่านใหม่' : 'เปิดใช้งานบัญชีพอร์ทัล'}</h1>
        <p className="mt-1 text-slate-500">สำหรับคนไข้ ใช้ HN และรหัส 6 หลักที่ได้รับจากคลินิก</p>

        <div className="mt-6 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {!checked ? (
            <form onSubmit={onCheck} className="space-y-4">
              {error && <Alert>{error}</Alert>}
              <Field label="HN (เลขประจำตัวคนไข้)" hint="ดูได้จากใบนัดหรือใบเสร็จ เช่น HN000002">
                <Input value={hn} onChange={(e) => setHn(e.target.value.toUpperCase())} placeholder="HN000000" autoCapitalize="characters" autoComplete="off" className="font-mono" autoFocus />
              </Field>
              <Field label="รหัสเปิดใช้งาน 6 หลัก">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  className="text-center font-mono text-xl tracking-[0.4em]"
                />
              </Field>
              <Button type="submit" className="h-11 w-full" loading={busy}>
                ถัดไป
              </Button>
            </form>
          ) : (
            <form onSubmit={onActivate} className="animate-fade-in space-y-4">
              <p className="text-slate-700 dark:text-slate-300">
                สวัสดีคุณ{checked.firstName}{' '}
                {checked.existingUsername ? (
                  <>
                    บัญชีของคุณคือ <span className="font-mono font-medium">{checked.existingUsername}</span> ตั้งรหัสผ่านใหม่ได้เลย
                  </>
                ) : (
                  'ตั้งชื่อผู้ใช้และรหัสผ่านสำหรับเข้าพอร์ทัล'
                )}
              </p>
              {error && <Alert>{error}</Alert>}
              {!checked.existingUsername && (
                <Field label="ชื่อผู้ใช้" hint="ภาษาอังกฤษตัวเล็ก ตัวเลข . _ - (3–30 ตัว)">
                  <Input value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))} autoCapitalize="none" autoComplete="username" spellCheck={false} className="font-mono" autoFocus />
                </Field>
              )}
              <Field label="รหัสผ่าน" hint="อย่างน้อย 8 ตัวอักษร">
                <div className="relative">
                  <Input type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className="pr-11" />
                  <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <Field label="ยืนยันรหัสผ่าน">
                <Input type={showPw ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
              </Field>
              <Button type="submit" className="h-11 w-full" loading={busy}>
                {checked.existingUsername ? 'บันทึกรหัสผ่านใหม่และเข้าสู่ระบบ' : 'เปิดใช้งานและเข้าสู่ระบบ'}
              </Button>
            </form>
          )}
        </div>

        <Link to="/login" className="mt-5 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600">
          <ArrowLeft className="size-4" /> กลับไปหน้าเข้าสู่ระบบ
        </Link>
        <p className="mt-3 text-sm text-slate-500">ยังไม่มีรหัส หรือรหัสหมดอายุ? ติดต่อเคาน์เตอร์คลินิก หรือโทร 02-123-4567</p>
      </div>
    </main>
  )
}
