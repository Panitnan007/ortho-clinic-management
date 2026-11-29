import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { InstallmentState, PlanStatus, TreatmentPlan, Visit } from '@/lib/types'

export const planStatusTone: Record<PlanStatus, 'blue' | 'amber' | 'green' | 'gray'> = {
  IN_TREATMENT: 'blue',
  RETAINER: 'amber',
  COMPLETED: 'green',
  CANCELLED: 'gray',
}

export const installmentStateLabel: Record<InstallmentState, string> = {
  PAID: 'ชำระแล้ว',
  PARTIAL: 'ชำระบางส่วน',
  OVERDUE: 'เกินกำหนด',
  UPCOMING: 'ยังไม่ถึงกำหนด',
  WAIVED: 'ยกเว้น (แผนยกเลิก)',
}

export const installmentStateTone: Record<InstallmentState, 'green' | 'amber' | 'red' | 'gray' | 'blue'> = {
  PAID: 'green',
  PARTIAL: 'amber',
  OVERDUE: 'red',
  UPCOMING: 'gray',
  WAIVED: 'gray',
}

/**
 * Label + colour for an installment row. Due today is "UPCOMING" to the server (not late yet),
 * but the front desk needs to see it is payable now.
 */
export function installmentBadge(i: { state: InstallmentState; dueDate: string }, today: string) {
  if (i.state === 'UPCOMING' && i.dueDate === today) return { label: 'ครบกำหนด', tone: 'amber' as const }
  if (i.state === 'PARTIAL' && i.dueDate === today) return { label: 'ชำระบางส่วน', tone: 'amber' as const }
  return { label: installmentStateLabel[i.state], tone: installmentStateTone[i.state] }
}

export const installmentLabel = (seq: number, count?: number) => (seq === 0 ? 'เงินดาวน์' : count ? `งวดที่ ${seq}/${count}` : `งวดที่ ${seq}`)

export function usePlan(id: number) {
  return useQuery({
    queryKey: ['plan', id],
    queryFn: () => api.get<TreatmentPlan>(`/treatment-plans/${id}`).then((r) => r.data),
  })
}

export function useVisits(params: { planId?: number; patientId?: number }) {
  return useQuery({
    queryKey: ['visits', params],
    queryFn: () => api.get<Visit[]>('/visits', { params }).then((r) => r.data),
    enabled: !!(params.planId || params.patientId),
  })
}

/** Quick-pick procedures for the visit form — tapping one appends it to the text. */
export const COMMON_PROCEDURES = [
  'ปรับลวด',
  'เปลี่ยนยางสี',
  'เปลี่ยนยางดึงฟัน',
  'ติดเครื่องมือจัดฟัน',
  'ถอดเครื่องมือ',
  'พิมพ์ปาก',
  'ขูดหินปูน',
  'ถอนฟัน',
  'เปลี่ยนชุดอุปกรณ์จัดฟันใส',
  'ใส่รีเทนเนอร์',
  'ตรวจความคืบหน้า',
]
