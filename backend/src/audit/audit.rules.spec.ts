import { AUDITED_ROUTES, describe as describeChange, entityIdOf, routeKey } from './audit.rules.js';

describe('routeKey', () => {
  it('drops the global /api prefix and keeps the pattern', () => {
    expect(routeKey('post', '/api/payments/:id/void')).toBe('POST /payments/:id/void');
  });
  it('maps the money and patient routes', () => {
    for (const key of ['POST /payments', 'POST /payments/:id/void', 'POST /charges/:id/void', 'POST /patients', 'PATCH /appointments/:id/cancel']) {
      expect(AUDITED_ROUTES[key]).toBeDefined();
    }
  });
  it('does not record read-only or preview calls', () => {
    expect(AUDITED_ROUTES['POST /treatment-plans/preview']).toBeUndefined();
    expect(AUDITED_ROUTES['GET /patients']).toBeUndefined();
  });
});

describe('describe', () => {
  it('summarises a voided receipt', () => {
    const text = describeChange(
      { reason: 'บันทึกยอดผิด' },
      { receiptNo: 'RC6911-00004', total: 500, patient: { hn: 'HN000002', firstName: 'ธนกร', lastName: 'ศรีสวัสดิ์' } },
    );
    expect(text).toBe('RC6911-00004 · HN000002 · คุณธนกร ศรีสวัสดิ์ · 500.00 บาท · เหตุผล: บันทึกยอดผิด');
  });

  it('names the new patient', () => {
    expect(describeChange({}, { id: 11, hn: 'HN000011', firstName: 'ชนิดา', lastName: 'พรหมมา' })).toBe('HN000011 · คุณชนิดา พรหมมา');
  });

  it('shows an appointment time in Bangkok and the new status in Thai', () => {
    const text = describeChange({ status: 'NO_SHOW' }, { startAt: '2026-11-30T03:00:00.000Z', patient: { firstName: 'ภูมิ', lastName: 'ใจกล้า' } });
    expect(text).toContain('คุณภูมิ ใจกล้า');
    expect(text).toContain('10:00');
    expect(text).toContain('สถานะ → ไม่มาตามนัด');
  });

  it('never includes a password', () => {
    const text = describeChange({ username: 'nurse1', password: 'secret123' }, { id: 5, username: 'nurse1', fullName: 'x' });
    expect(text).toBe('nurse1');
    expect(text).not.toContain('secret');
  });

  it('returns null when there is nothing to say', () => {
    expect(describeChange(undefined, undefined)).toBeNull();
  });
});

describe('entityIdOf', () => {
  it('prefers the :id in the URL', () => {
    expect(entityIdOf({ id: '12' }, { id: 99 })).toBe(12);
  });
  it('falls back to the id of the created record', () => {
    expect(entityIdOf({}, { id: 99 })).toBe(99);
    expect(entityIdOf(undefined, { nope: 1 })).toBeNull();
  });
});
