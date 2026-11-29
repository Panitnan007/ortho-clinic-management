import { BadRequestException, NotFoundException, UnauthorizedException, type ArgumentsHost } from '@nestjs/common';
import { ThaiHttpExceptionFilter } from './thai-http.filter.js';

/** Runs the filter and returns what it would send */
function run(exception: Error & { getStatus(): number; getResponse(): string | object }) {
  let sent: { status?: number; body?: Record<string, unknown> } = {};
  const res = { status: (s: number) => ({ json: (b: Record<string, unknown>) => (sent = { status: s, body: b }) }) };
  const host = { switchToHttp: () => ({ getResponse: () => res }) } as unknown as ArgumentsHost;
  new ThaiHttpExceptionFilter().catch(exception as never, host);
  return sent;
}

describe('ThaiHttpExceptionFilter', () => {
  it('keeps Thai messages as they are', () => {
    expect(run(new NotFoundException('ไม่พบข้อมูลคนไข้')).body?.message).toBe('ไม่พบข้อมูลคนไข้');
  });

  it('replaces English framework messages', () => {
    expect(run(new UnauthorizedException()).body?.message).toBe('กรุณาเข้าสู่ระบบ หรือเซสชันหมดอายุแล้ว');
    expect(run(new BadRequestException('Validation failed (numeric string is expected)')).body?.message).toBe('รหัสอ้างอิงต้องเป็นตัวเลข');
    expect(run(new NotFoundException('Cannot GET /api/nope')).body?.message).toBe('ไม่พบ API นี้');
  });

  it('keeps the status and the response shape', () => {
    const { status, body } = run(new BadRequestException(['กรุณากรอกชื่อ', 'name should not be empty']));
    expect(status).toBe(400);
    expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request', message: ['กรุณากรอกชื่อ', 'ข้อมูลไม่ถูกต้อง'] });
  });
});
