import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, KeyRound, MessageSquareText, Printer } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { dayjs } from '@/lib/format'
import type { Patient } from '@/lib/types'
import { Alert, Button, Modal, Spinner, Tag } from '@/components/ui'

interface PortalStatus {
  account: { username: string; isActive: boolean; createdAt: string } | null
  pendingCode: { expiresAt: string; issuedAt: string } | null
}
interface IssuedCode {
  code: string
  expiresAt: string
  hasAccount: boolean
  smsTo: string | null
  patient: { hn: string; firstName: string; lastName: string }
}

/** Where the patient goes to use the code: this app's /activate page */
const activateUrl = () =>
  // the static build (Live Server) uses hash routes
  import.meta.env.BASE_URL === './' ? `${location.origin}${location.pathname}#/activate` : `${location.origin}/activate`

/** A small slip to hand to the patient: printed from its own window so nothing else on the page prints. */
function printSlip(c: IssuedCode) {
  const w = window.open('', '_blank', 'width=420,height=560')
  if (!w) return
  const exp = dayjs(c.expiresAt).format('D MMMM BBBB HH:mm')
  w.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>รหัสเปิดใช้งานพอร์ทัล</title>
<style>body{font-family:Sarabun,Tahoma,sans-serif;padding:24px;color:#111}h1{font-size:18px;margin:0 0 4px}
.code{font:700 40px/1.2 ui-monospace,Consolas,monospace;letter-spacing:8px;border:2px dashed #333;border-radius:8px;text-align:center;padding:12px;margin:16px 0}
p{margin:6px 0;font-size:14px}.muted{color:#555}ol{padding-left:20px;font-size:14px}</style></head><body>
<h1>OrthoCare คลินิกทันตกรรมจัดฟัน</h1><p class="muted">${c.hasAccount ? 'รหัสสำหรับตั้งรหัสผ่านใหม่' : 'รหัสเปิดใช้งาน'}พอร์ทัลคนไข้</p>
<p>คุณ${c.patient.firstName} ${c.patient.lastName} · <b>${c.patient.hn}</b></p>
<div class="code">${c.code}</div>
<ol><li>เปิด ${activateUrl()}</li><li>กรอก HN และรหัส 6 หลักนี้</li><li>${c.hasAccount ? 'ตั้งรหัสผ่านใหม่' : 'ตั้งชื่อผู้ใช้และรหัสผ่านของคุณเอง'}</li></ol>
<p class="muted">ใช้ได้ครั้งเดียว ภายใน ${exp} น. · กรอกผิด 5 ครั้งรหัสจะถูกยกเลิก<br>อย่าให้รหัสนี้กับผู้อื่น</p>
<script>window.onload=()=>{window.print()}</script></body></html>`)
  w.document.close()
}

/**
 * Front desk: give a patient access to the portal. After checking the patient's ID, issue a one-time code
 * (printed slip or simulated SMS); the patient then sets their own username and password. The same button
 * issues a new code when they forget their password.
 */
export function PortalAccountModal({ open, onClose, patient }: { open: boolean; onClose: () => void; patient: Patient }) {
  const qc = useQueryClient()
  const [issued, setIssued] = useState<IssuedCode | null>(null)
  const { data: status, isLoading } = useQuery({
    queryKey: ['portal-status', patient.id],
    queryFn: () => api.get<PortalStatus>(`/patients/${patient.id}/portal`).then((r) => r.data),
    enabled: open,
  })
  // The code is shown once: closing forgets it
  const close = () => {
    setIssued(null)
    onClose()
  }

  const issue = useMutation({
    mutationFn: (sendSms: boolean) => api.post<IssuedCode>(`/patients/${patient.id}/portal/code`, { sendSms }).then((r) => r.data),
    onSuccess: (c) => {
      setIssued(c)
      qc.invalidateQueries({ queryKey: ['portal-status', patient.id] })
    },
  })

  const account = status?.account
  return (
    <Modal open={open} onClose={close} title="บัญชีพอร์ทัลคนไข้" footer={<Button variant="secondary" onClick={close}>ปิด</Button>}>
      {isLoading ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <div className="num rounded-md border border-slate-200 px-3 py-2.5 dark:border-slate-800">
            <p className="font-medium text-slate-900 dark:text-slate-100">
              คุณ{patient.firstName} {patient.lastName} <span className="font-mono text-sm text-slate-500">{patient.hn}</span>
            </p>
            {account ? (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Tag tone={account.isActive ? 'green' : 'gray'}>{account.isActive ? 'มีบัญชีแล้ว' : 'บัญชีถูกปิด'}</Tag>
                ชื่อผู้ใช้ <span className="font-mono">{account.username}</span> · สร้างเมื่อ {dayjs(account.createdAt).format('D MMM BBBB')}
              </p>
            ) : (
              <p className="mt-1 text-sm text-slate-500">ยังไม่มีบัญชีพอร์ทัล</p>
            )}
            {status?.pendingCode && !issued && (
              <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
                มีรหัสที่ยังไม่ได้ใช้ หมดอายุ {dayjs(status.pendingCode.expiresAt).format('D MMM BBBB HH:mm')} น. (ออกรหัสใหม่ รหัสเดิมจะใช้ไม่ได้)
              </p>
            )}
          </div>

          {issued ? (
            <div className="animate-fade-in space-y-3 text-center">
              <p className="flex items-center justify-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-5" /> {issued.hasAccount ? 'รหัสตั้งรหัสผ่านใหม่' : 'รหัสเปิดใช้งาน'}
              </p>
              <p className="rounded-lg border-2 border-dashed border-slate-300 py-3 font-mono text-4xl font-bold tracking-[0.35em] text-slate-900 dark:border-slate-600 dark:text-white">{issued.code}</p>
              <p className="text-sm text-slate-500">
                ใช้ได้ครั้งเดียว ถึง {dayjs(issued.expiresAt).format('D MMM BBBB HH:mm')} น. · ระบบเก็บรหัสแบบเข้ารหัส จะแสดงรหัสนี้แค่ครั้งนี้
              </p>
              {issued.smsTo && <Alert tone="amber">ส่ง SMS (จำลอง) ไปที่ {issued.smsTo} แล้ว</Alert>}
              <p className="text-sm text-slate-600 dark:text-slate-300">
                ให้คนไข้เปิดหน้า "เปิดใช้งานบัญชีพอร์ทัล" (ลิงก์อยู่ใต้ปุ่มเข้าสู่ระบบ) กรอก HN + รหัสนี้ แล้ว{issued.hasAccount ? 'ตั้งรหัสผ่านใหม่' : 'ตั้งชื่อผู้ใช้และรหัสผ่านเอง'}
              </p>
              <Button variant="secondary" onClick={() => printSlip(issued)}>
                <Printer className="size-4" /> พิมพ์ใบรหัสให้คนไข้
              </Button>
            </div>
          ) : (
            <>
              {issue.isError && <Alert>{errorMessage(issue.error)}</Alert>}
              <Alert tone="amber">ตรวจบัตรประชาชนหรือยืนยันตัวตนคนไข้ก่อนออกรหัส รหัสนี้ใช้เข้าดูข้อมูลการรักษาและการเงินของคนไข้ได้</Alert>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button loading={issue.isPending && issue.variables === false} disabled={issue.isPending} onClick={() => issue.mutate(false)}>
                  <KeyRound className="size-4" /> {account ? 'ออกรหัสตั้งรหัสผ่านใหม่' : 'ออกรหัสเปิดใช้งาน'}
                </Button>
                <Button variant="secondary" loading={issue.isPending && issue.variables === true} disabled={issue.isPending} onClick={() => issue.mutate(true)}>
                  <MessageSquareText className="size-4" /> ออกรหัส + ส่ง SMS (จำลอง)
                </Button>
              </div>
              {account && <p className="text-sm text-slate-500">ใช้เมื่อคนไข้ลืมรหัสผ่าน: ชื่อผู้ใช้เดิมจะยังอยู่ คนไข้ตั้งรหัสผ่านใหม่เองด้วยรหัสนี้</p>}
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
