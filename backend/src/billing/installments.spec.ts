import { addMonths, buildSchedule, fromSatang, ScheduleError, summarizeSchedule, toSatang } from './installments.js';

const baht = (n: number) => n * 100;
const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);

describe('toSatang / fromSatang', () => {
  it.each([
    ['45000', 4_500_000],
    ['45,000.50', 4_500_050],
    ['0.1', 10],
    ['0.01', 1],
    [12345.67, 1_234_567],
    ['-20.5', -2050],
  ])('%s → %i satang', (input, expected) => {
    expect(toSatang(input)).toBe(expected);
  });

  it('rejects more than two decimal places and garbage', () => {
    expect(() => toSatang('1.005')).toThrow();
    expect(() => toSatang('abc')).toThrow();
    expect(() => toSatang('')).toThrow();
  });

  it('round-trips', () => {
    for (const s of [0, 1, 99, 100, 1_234_567, -2050]) expect(toSatang(fromSatang(s))).toBe(s);
    expect(fromSatang(1_234_507)).toBe('12345.07');
  });
});

describe('addMonths', () => {
  it('moves to the same day next month', () => {
    expect(addMonths('2026-11-15', 1)).toBe('2026-12-15');
  });

  it('rolls over the year', () => {
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
    expect(addMonths('2026-12-31', 1)).toBe('2027-01-31');
    expect(addMonths('2026-01-10', 36)).toBe('2029-01-10');
  });

  it('clamps the 31st to the end of shorter months without drifting', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31'); // not stuck on the 28th
    expect(addMonths('2026-01-31', 3)).toBe('2026-04-30');
  });

  it('handles leap years', () => {
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  });

  it('rejects impossible dates', () => {
    expect(() => addMonths('2026-02-30', 1)).toThrow();
    expect(() => addMonths('2026-13-01', 1)).toThrow();
    expect(() => addMonths('1/2/2026', 1)).toThrow();
  });
});

describe('buildSchedule', () => {
  const start = '2026-12-01';

  it('splits evenly when it divides', () => {
    const s = buildSchedule({ totalPrice: baht(45_000), downPayment: baht(5_000), installmentCount: 10, startDate: start });
    expect(s).toHaveLength(11);
    expect(s[0]).toEqual({ seq: 0, dueDate: '2026-12-01', amount: baht(5_000) });
    expect(s.slice(1).every((i) => i.amount === baht(4_000))).toBe(true);
    expect(s[1].dueDate).toBe('2027-01-01');
    expect(s[10].dueDate).toBe('2027-10-01');
  });

  it('rounds installments to whole baht and puts the remainder in the last one', () => {
    const s = buildSchedule({ totalPrice: baht(50_000), downPayment: 0, installmentCount: 7, startDate: start });
    expect(s.map((i) => i.amount / 100)).toEqual([7142, 7142, 7142, 7142, 7142, 7142, 7148]);
    expect(sum(s)).toBe(baht(50_000));
  });

  it('keeps satang in the last installment', () => {
    const s = buildSchedule({ totalPrice: toSatang('35000.50'), downPayment: 0, installmentCount: 3, startDate: start });
    expect(s.map((i) => fromSatang(i.amount))).toEqual(['11666.00', '11666.00', '11668.50']);
    expect(sum(s)).toBe(toSatang('35000.50'));
  });

  it('a single installment carries the whole balance, satang included', () => {
    const s = buildSchedule({ totalPrice: toSatang('10000.18'), downPayment: baht(2_000), installmentCount: 1, startDate: start });
    expect(s.map((i) => fromSatang(i.amount))).toEqual(['2000.00', '8000.18']);
  });

  it('has no down-payment row when the down payment is 0', () => {
    const s = buildSchedule({ totalPrice: baht(30_000), downPayment: 0, installmentCount: 3, startDate: start });
    expect(s.map((i) => i.seq)).toEqual([1, 2, 3]);
  });

  it('supports paying in full (0 installments)', () => {
    const s = buildSchedule({ totalPrice: baht(15_000), downPayment: baht(15_000), installmentCount: 0, startDate: start });
    expect(s).toEqual([{ seq: 0, dueDate: start, amount: baht(15_000) }]);
  });

  it('down payment equal to total leaves nothing to finance', () => {
    const s = buildSchedule({ totalPrice: baht(15_000), downPayment: baht(15_000), installmentCount: 0, startDate: start });
    expect(sum(s)).toBe(baht(15_000));
  });

  it('clamps month-end due dates', () => {
    const s = buildSchedule({ totalPrice: baht(4_000), downPayment: baht(1_000), installmentCount: 3, startDate: '2026-01-31' });
    expect(s.map((i) => i.dueDate)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  });

  it.each([
    [{ totalPrice: 0, downPayment: 0, installmentCount: 1 }, 'ราคารวม'],
    [{ totalPrice: baht(100), downPayment: baht(200), installmentCount: 1 }, 'เงินดาวน์ต้องไม่เกิน'],
    [{ totalPrice: baht(100), downPayment: -1, installmentCount: 1 }, 'ติดลบ'],
    [{ totalPrice: baht(100), downPayment: baht(50), installmentCount: 0 }, '0 งวด'],
    [{ totalPrice: baht(100), downPayment: 0, installmentCount: 2.5 }, 'จำนวนงวด'],
    [{ totalPrice: baht(100), downPayment: 0, installmentCount: 61 }, 'จำนวนงวด'],
    [{ totalPrice: 150, downPayment: 0, installmentCount: 3 }, 'น้อยเกินไป'], // 1.50 baht over 3 months
  ])('rejects invalid input %#', (input, message) => {
    expect(() => buildSchedule({ startDate: start, ...input })).toThrow(ScheduleError);
    expect(() => buildSchedule({ startDate: start, ...input })).toThrow(message);
  });

  it('always adds up to the total price, for many random plans', () => {
    // Deterministic pseudo-random generator so a failure is reproducible
    let seed = 42;
    const rand = (max: number) => {
      seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
      return seed % max;
    };
    for (let i = 0; i < 2_000; i++) {
      const installmentCount = 1 + rand(36);
      const totalPrice = installmentCount * 100 + rand(20_000_000); // ≥ 1 baht per month
      const downPayment = rand(Math.floor(totalPrice / 2));
      const s = buildSchedule({ totalPrice, downPayment, installmentCount, startDate: start });

      expect(sum(s)).toBe(totalPrice);
      const monthly = s.filter((x) => x.seq > 0);
      expect(monthly).toHaveLength(installmentCount);
      expect(monthly.every((x) => x.amount > 0)).toBe(true);
      // every installment but the last is the same whole-baht amount
      expect(new Set(monthly.slice(0, -1).map((x) => x.amount)).size).toBeLessThanOrEqual(1);
      // all but the last are whole baht (with one installment, that one is also the last and takes the satang)
      expect(monthly.slice(0, -1).every((x) => x.amount % 100 === 0)).toBe(true);
      // the last one is never smaller, and exceeds the others by less than one baht per installment
      expect(monthly.at(-1)!.amount - monthly[0].amount).toBeGreaterThanOrEqual(0);
      expect(monthly.at(-1)!.amount - monthly[0].amount).toBeLessThan(installmentCount * 100);
    }
  });
});

describe('summarizeSchedule', () => {
  it('describes the plan for the form preview', () => {
    const s = summarizeSchedule({ totalPrice: baht(50_000), downPayment: baht(10_000), installmentCount: 24, startDate: '2026-12-01' });
    expect(s).toMatchObject({
      downPayment: baht(10_000),
      financed: baht(40_000),
      perInstallment: baht(1_666),
      lastInstallment: baht(40_000 - 1_666 * 23),
      firstDueDate: '2027-01-01',
      lastDueDate: '2028-12-01',
    });
  });
});
