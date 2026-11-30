import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { Alert, Button, Field, Modal, Textarea } from '@/components/ui'
import { toast } from '@/components/toast'

/**
 * Asks why, then cancels a receipt or an extra charge entered by mistake. The record is kept, marked
 * "ยกเลิกแล้ว" with the reason, and whatever it paid (or charged) is owed again (or no longer owed).
 */
export function VoidModal({
  open,
  onClose,
  title,
  what,
  consequence,
  endpoint,
}: {
  open: boolean
  onClose: () => void
  title: string
  /** e.g. "ใบเสร็จ RC6911-00004 ยอด 500.00 บาท" */
  what: string
  /** what happens to the balance, shown before confirming */
  consequence: string
  /** POST target, e.g. /payments/12/void */
  endpoint: string
}) {
  const qc = useQueryClient()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: () => api.post(endpoint, { reason: reason.trim() }),
    onSuccess: () => {
      for (const key of ['billing', 'receipt', 'overdue', 'due-today', 'dashboard', 'payments']) qc.invalidateQueries({ queryKey: [key] })
      toast.success('ยกเลิกเรียบร้อย')
      setReason('')
      onClose()
    },
    onError: (e) => setError(errorMessage(e)),
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!reason.trim()) return setError('กรุณาระบุเหตุผลที่ยกเลิก')
    mutation.mutate()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            ไม่ยกเลิก
          </Button>
          <Button variant="danger" type="submit" form="void-form" loading={mutation.isPending}>
            ยืนยันการยกเลิก
          </Button>
        </>
      }
    >
      <form id="void-form" onSubmit={onSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <p className="font-medium text-slate-900 dark:text-slate-100">{what}</p>
        <Alert tone="amber">{consequence} รายการเดิมไม่ถูกลบ แต่จะแสดงว่า "ยกเลิกแล้ว" พร้อมเหตุผลและชื่อผู้ยกเลิก</Alert>
        <Field label="เหตุผลที่ยกเลิก" required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น บันทึกยอดผิด รับจริง 600 บาท" maxLength={500} autoFocus />
        </Field>
      </form>
    </Modal>
  )
}
