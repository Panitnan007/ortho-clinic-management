import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { planTypeLabel } from '@/lib/format'
import type { PatientBilling } from '@/lib/types'
import { installmentLabel } from '../treatments/shared'

export function usePatientBilling(patientId: number | undefined) {
  return useQuery({
    queryKey: ['billing', patientId],
    queryFn: () => api.get<PatientBilling>(`/billing/patients/${patientId}`).then((r) => r.data),
    enabled: !!patientId,
  })
}

/** One thing the patient owes: an installment or an extra charge. */
export interface DueItem {
  key: string
  kind: 'INSTALLMENT' | 'CHARGE'
  label: string
  sub: string
  dueDate: string
  /** Same-day tie-break, as on the server */
  order: number
  outstanding: number
  overdue: boolean
}

const toSatang = (baht: number) => Math.round(baht * 100)

/**
 * Everything still owed, in the order a payment is applied: oldest due date first,
 * installments before charges on the same day. Mirrors allocatePayment() in the API (backend/src/billing/ledger.ts).
 */
export function outstandingItems(b: PatientBilling, today: string): DueItem[] {
  const items: DueItem[] = []
  for (const p of b.plans) {
    if (p.status === 'CANCELLED') continue
    for (const i of p.installments) {
      if (i.outstanding <= 0) continue
      items.push({
        key: `i${i.id}`,
        kind: 'INSTALLMENT',
        label: installmentLabel(i.seq, p.installmentCount),
        sub: planTypeLabel[p.type],
        dueDate: i.dueDate,
        order: i.seq,
        outstanding: i.outstanding,
        overdue: i.dueDate < today,
      })
    }
  }
  for (const c of b.charges) {
    if (c.voidedAt) continue
    const left = (toSatang(c.amount) - toSatang(c.paid)) / 100
    if (left <= 0) continue
    items.push({ key: `c${c.id}`, kind: 'CHARGE', label: c.description, sub: 'ค่าใช้จ่ายเพิ่มเติม', dueDate: c.chargeDate, order: c.id, outstanding: left, overdue: c.chargeDate < today })
  }
  return items.sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || (a.kind === b.kind ? 0 : a.kind === 'INSTALLMENT' ? -1 : 1) || a.order - b.order,
  )
}

/** How a payment of `amount` baht would be split across `items` (already in order). */
export function previewAllocation(amount: number, items: DueItem[]) {
  let left = toSatang(amount)
  const rows: { item: DueItem; take: number; full: boolean }[] = []
  for (const item of items) {
    if (left <= 0) break
    const owe = toSatang(item.outstanding)
    const take = Math.min(owe, left)
    rows.push({ item, take: take / 100, full: take === owe })
    left -= take
  }
  return rows
}
