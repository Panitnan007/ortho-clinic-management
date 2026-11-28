import { PlanStatus as P } from '../generated/prisma/enums.js';
import { canChangePlanStatus } from './plans.rules.js';

describe('plan status transitions', () => {
  it.each([
    [P.IN_TREATMENT, P.RETAINER, true],
    [P.IN_TREATMENT, P.COMPLETED, true],
    [P.IN_TREATMENT, P.CANCELLED, true],
    [P.RETAINER, P.COMPLETED, true],
    [P.RETAINER, P.CANCELLED, true],
    [P.RETAINER, P.IN_TREATMENT, false],
    [P.COMPLETED, P.IN_TREATMENT, false],
    [P.COMPLETED, P.CANCELLED, false],
    [P.CANCELLED, P.IN_TREATMENT, false],
  ])('%s → %s : %s', (from, to, allowed) => {
    expect(canChangePlanStatus(from, to)).toBe(allowed);
  });
});
