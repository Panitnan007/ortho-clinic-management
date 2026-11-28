import { allocatePayment, installmentState, summarizeBalance, todayInBangkok, type DueItem } from './ledger.js';

const inst = (id: number, dueDate: string, outstanding: number, order = id): DueItem => ({ kind: 'INSTALLMENT', id, dueDate, order, outstanding });
const charge = (id: number, dueDate: string, outstanding: number): DueItem => ({ kind: 'CHARGE', id, dueDate, order: id, outstanding });

describe('todayInBangkok', () => {
  it('uses Thai time, not UTC', () => {
    // 2026-11-30 18:30 UTC is already 1 Dec in Bangkok (UTC+7)
    expect(todayInBangkok(new Date('2026-11-30T18:30:00Z'))).toBe('2026-12-01');
    expect(todayInBangkok(new Date('2026-11-30T16:59:59Z'))).toBe('2026-11-30');
  });
});

describe('allocatePayment (FIFO)', () => {
  const dues = [
    inst(3, '2027-02-01', 4000_00),
    inst(1, '2026-12-01', 4000_00),
    inst(2, '2027-01-01', 4000_00),
  ];

  it('pays the oldest installment first', () => {
    const r = allocatePayment(4000_00, dues);
    expect(r.allocations).toEqual([{ kind: 'INSTALLMENT', id: 1, amount: 4000_00 }]);
    expect(r.remaining).toBe(0);
  });

  it('spills over into the next installment', () => {
    const r = allocatePayment(6000_00, dues);
    expect(r.allocations).toEqual([
      { kind: 'INSTALLMENT', id: 1, amount: 4000_00 },
      { kind: 'INSTALLMENT', id: 2, amount: 2000_00 },
    ]);
  });

  it('continues a partially paid installment before the next one', () => {
    const r = allocatePayment(3000_00, [inst(1, '2026-12-01', 1500_00), inst(2, '2027-01-01', 4000_00)]);
    expect(r.allocations).toEqual([
      { kind: 'INSTALLMENT', id: 1, amount: 1500_00 },
      { kind: 'INSTALLMENT', id: 2, amount: 1500_00 },
    ]);
  });

  it('skips items that are already fully paid', () => {
    const r = allocatePayment(100_00, [inst(1, '2026-12-01', 0), inst(2, '2027-01-01', 4000_00)]);
    expect(r.allocations).toEqual([{ kind: 'INSTALLMENT', id: 2, amount: 100_00 }]);
  });

  it('orders charges and installments together by due date; installments first on the same day', () => {
    const r = allocatePayment(10_000_00, [
      inst(1, '2027-01-01', 4000_00),
      charge(7, '2026-12-15', 800_00), // older than the installment → paid first
      charge(8, '2027-01-01', 500_00), // same day as installment 1 → after it
    ]);
    expect(r.allocations.map((a) => `${a.kind}:${a.id}:${a.amount / 100}`)).toEqual([
      'CHARGE:7:800',
      'INSTALLMENT:1:4000',
      'CHARGE:8:500',
    ]);
    expect(r.remaining).toBe(10_000_00 - 5300_00);
  });

  it('reports what is left when paying more than is owed', () => {
    expect(allocatePayment(20_000_00, dues).remaining).toBe(8000_00);
  });

  it('never allocates more than the payment, and never more than an item owes', () => {
    for (const amount of [1, 99, 4000_00, 4000_01, 11_999_99, 12_000_00]) {
      const r = allocatePayment(amount, dues);
      const total = r.allocations.reduce((s, a) => s + a.amount, 0);
      expect(total + r.remaining).toBe(amount);
      for (const a of r.allocations) expect(a.amount).toBeLessThanOrEqual(dues.find((d) => d.id === a.id)!.outstanding);
    }
  });

  it('rejects zero, negative and fractional-satang payments', () => {
    expect(() => allocatePayment(0, dues)).toThrow();
    expect(() => allocatePayment(-5, dues)).toThrow();
    expect(() => allocatePayment(10.5, dues)).toThrow();
  });
});

describe('installmentState', () => {
  const today = '2026-12-10';
  it.each([
    [{ amount: 100, paid: 100, dueDate: '2026-11-01' }, 'PAID'],
    [{ amount: 100, paid: 0, dueDate: '2026-12-09' }, 'OVERDUE'],
    [{ amount: 100, paid: 40, dueDate: '2026-12-09' }, 'OVERDUE'], // partly paid but late is still late
    [{ amount: 100, paid: 0, dueDate: '2026-12-10' }, 'UPCOMING'], // due today is not overdue yet
    [{ amount: 100, paid: 40, dueDate: '2027-01-10' }, 'PARTIAL'],
    [{ amount: 100, paid: 0, dueDate: '2027-01-10' }, 'UPCOMING'],
    [{ amount: 100, paid: 0, dueDate: '2026-11-01', planCancelled: true }, 'WAIVED'],
    [{ amount: 100, paid: 100, dueDate: '2026-11-01', planCancelled: true }, 'PAID'],
  ])('%o → %s', (i, state) => {
    expect(installmentState(i, today)).toBe(state);
  });
});

describe('summarizeBalance', () => {
  const today = '2027-02-15';

  it('adds up plan installments and extra charges', () => {
    const s = summarizeBalance(
      [
        { amount: 5000_00, paid: 5000_00, dueDate: '2026-12-01' }, // down payment, paid
        { amount: 4000_00, paid: 4000_00, dueDate: '2027-01-01' },
        { amount: 4000_00, paid: 1000_00, dueDate: '2027-02-01' }, // overdue, 3,000 left
        { amount: 4000_00, paid: 0, dueDate: '2027-03-01' },
      ],
      [
        { amount: 800_00, paid: 800_00 },
        { amount: 1200_00, paid: 0 },
      ],
      today,
    );
    expect(s).toEqual({
      billed: 19_000_00,
      paid: 10_800_00,
      outstanding: 8200_00,
      overdueAmount: 3000_00,
      overdueCount: 1,
      nextDue: { dueDate: '2027-03-01', amount: 4000_00 },
    });
  });

  it('does not count the unpaid part of a cancelled plan as owed', () => {
    const s = summarizeBalance(
      [
        { amount: 5000_00, paid: 5000_00, dueDate: '2026-12-01', planCancelled: true },
        { amount: 4000_00, paid: 0, dueDate: '2027-01-01', planCancelled: true },
      ],
      [],
      today,
    );
    expect(s).toMatchObject({ billed: 5000_00, paid: 5000_00, outstanding: 0, overdueCount: 0, nextDue: null });
  });

  it('is all zeros for a patient with nothing billed', () => {
    expect(summarizeBalance([], [], today)).toEqual({ billed: 0, paid: 0, outstanding: 0, overdueAmount: 0, overdueCount: 0, nextDue: null });
  });
});
