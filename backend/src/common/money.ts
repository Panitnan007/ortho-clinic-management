import { fromSatang, toSatang, type Satang } from '../billing/installments.js';

/** Prisma Decimal (or anything with toString) → integer satang */
export const satangOf = (value: { toString(): string } | number): Satang => toSatang(value.toString());

/** Integer satang → number in baht for JSON responses (exact for 2 decimal places) */
export const bahtOf = (satang: Satang): number => Number(fromSatang(satang));

/** Prisma @db.Date value → "YYYY-MM-DD" */
export const dateOnly = (d: Date): string => d.toISOString().slice(0, 10);
