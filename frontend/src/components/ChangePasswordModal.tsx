import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '@/lib/api'
import { Alert, Button, Field, Input, Modal } from './ui'
import { toast } from './toast'

/** Change your own password (staff and patients alike). */
export function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Cleared on the way out, so the next opening starts empty
  const close = () => {
    setCurrent('')
    setNext('')
    setConfirm('')
    setError('')
    onClose()
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!current) return setError('กรุณากรอกรหัสผ่านปัจจุบัน')
    if (next.length < 8) return setError('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร')
    if (next !== confirm) return setError('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน')
    setBusy(true)
    try {
      await api.post('/auth/change-password', { currentPassword: current, newPassword: next })
      toast.success('เปลี่ยนรหัสผ่านแล้ว')
      close()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="เปลี่ยนรหัสผ่าน"
      footer={
        <>
          <Button variant="secondary" onClick={close}>ยกเลิก</Button>
          <Button type="submit" form="password-form" loading={busy}>บันทึก</Button>
        </>
      }
    >
      <form id="password-form" onSubmit={onSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Field label="รหัสผ่านปัจจุบัน">
          <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" autoFocus />
        </Field>
        <Field label="รหัสผ่านใหม่" hint="อย่างน้อย 8 ตัวอักษร">
          <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="ยืนยันรหัสผ่านใหม่">
          <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        </Field>
      </form>
    </Modal>
  )
}
