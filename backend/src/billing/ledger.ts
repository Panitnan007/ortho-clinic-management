/**
 * Payment allocation and balance rules — pure functions, unit tested in ledger.spec.ts.
 * Amounts are integer satang; dates are "YYYY-MM-DD" calendar dates.
 */
import type { Satang } from './installments.js';

/** Today's calendar date at the clinic, regardless of the server's timezone. */
export function todayInBangkok(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(now);
}

// ─── Allocation (FIFO) ───

export type DueKind = 'INSTALLMENT' | 'CHARGE';

export interface DueItem {
  kind: DueKind;
  id: number;
  dueDate: string;
  /** Tie-breaker for the same due date: installment seq, or charge id */
  order: number;
  outstanding: Satang;
}

export interface Allocation {
  kind: DueKind;
  id: number;
  amount: Satang;
}

/**
 * Pays the oldest debt first: everything is sorted by due date, so an overdue installment is
 * settled before this month's, and a charge from last month before an installment due next month.
 * On the same day, installments come before charges.
 */
export function allocatePayment(amount: Satang, items: readonly DueItem[]): { allocations: Allocation[]; remaining: Satang } {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Payment amount must be a positive number of satang');
  const queue = items
    .filter((i) => i.outstanding > 0)
    .toSorted(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        (a.kind === b.kind ? 0 : a.kind === 'INSTALLMENT' ? -1 : 1) ||
        a.order - b.order,
    );

  const allocations: Allocation[] = [];
  let remaining = amount;
  for (const item of queue) {
    if (remaining === 0) break;
    const take = Math.min(item.outstanding, remaining);
    allocations.push({ kind: item.kind, id: item.id, amount: take });
    remaining -= take;
  }
  return { allocations, remaining };
}

// ─── Installment state & balance ───

export type InstallmentState = 'PAID' | 'PARTIAL' | 'OVERDUE' | 'UPCOMING' | 'WAIVED';

export interface InstallmentLike {
  amount: Satang;
  paid: Satang;
  dueDate: string;
  /** The plan was cancelled: what's unpaid is no longer owed */
  planCancelled?: boolean;
}

export function installmentState(i: InstallmentLike, today: string): InstallmentState {
  if (i.paid >= i.amount) return 'PAID';
  if (i.planCancelled) return 'WAIVED';
  if (i.dueDate < today) return 'OVERDUE'; // past its due date and not fully paid (partial included)
  return i.paid > 0 ? 'PARTIAL' : 'UPCOMING';
}

export interface ChargeLike {
  amount: Satang;
  paid: Satang;
}

export interface BalanceSummary {
  /** What the patient owes in total: plan installments (paid part only for cancelled plans) + extra charges */
  billed: Satang;
  paid: Satang;
  outstanding: Satang;
  overdueAmount: Satang;
  overdueCount: number;
  nextDue: { dueDate: string; amount: Satang } | null;
}

export function summarizeBalance(installments: readonly InstallmentLike[], charges: readonly ChargeLike[], today: string): BalanceSummary {
  let billed = 0;
  let paid = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let nextDue: BalanceSummary['nextDue'] = null;

  for (const i of installments) {
    billed += i.planCancelled ? i.paid : i.amount;
    paid += i.paid;
    const state = installmentState(i, today);
    if (state === 'OVERDUE') {
      overdueAmount += i.amount - i.paid;
      overdueCount++;
    } else if ((state === 'UPCOMING' || state === 'PARTIAL') && (!nextDue || i.dueDate < nextDue.dueDate)) {
      nextDue = { dueDate: i.dueDate, amount: i.amount - i.paid };
    }
  }
  for (const c of charges) {
    billed += c.amount;
    paid += c.paid;
  }
  return { billed, paid, outstanding: billed - paid, overdueAmount, overdueCount, nextDue };
}
