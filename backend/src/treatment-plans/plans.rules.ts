import { PlanStatus } from '../generated/prisma/enums.js';

/** Statuses of a plan that is still running. A patient has at most one at a time. */
export const ACTIVE_PLAN_STATUSES: readonly PlanStatus[] = [PlanStatus.IN_TREATMENT, PlanStatus.RETAINER];

/**
 * กำลังรักษา → ใส่รีเทนเนอร์ → เสร็จสิ้น, and either running stage can be cancelled.
 * Completed and cancelled are final.
 */
export const PLAN_TRANSITIONS: Readonly<Record<PlanStatus, readonly PlanStatus[]>> = {
  IN_TREATMENT: [PlanStatus.RETAINER, PlanStatus.COMPLETED, PlanStatus.CANCELLED],
  RETAINER: [PlanStatus.COMPLETED, PlanStatus.CANCELLED],
  COMPLETED: [],
  CANCELLED: [],
};

export function canChangePlanStatus(from: PlanStatus, to: PlanStatus): boolean {
  return PLAN_TRANSITIONS[from].includes(to);
}
