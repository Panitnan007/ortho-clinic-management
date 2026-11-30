import { Catch, HttpException, HttpStatus, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';

const THAI = /[฀-๿]/;

/** Fallback Thai text per status, for framework errors that come with English defaults */
const BY_STATUS: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'ข้อมูลไม่ถูกต้อง',
  [HttpStatus.UNAUTHORIZED]: 'กรุณาเข้าสู่ระบบ หรือเซสชันหมดอายุแล้ว',
  [HttpStatus.FORBIDDEN]: 'คุณไม่มีสิทธิ์ใช้งานส่วนนี้',
  [HttpStatus.NOT_FOUND]: 'ไม่พบข้อมูลหรือหน้าที่ต้องการ',
  [HttpStatus.CONFLICT]: 'ข้อมูลขัดแย้งกับที่มีอยู่ในระบบ',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'ข้อมูลมีขนาดใหญ่เกินไป',
  [HttpStatus.TOO_MANY_REQUESTS]: 'ส่งคำขอถี่เกินไป กรุณาลองใหม่ภายหลัง',
};

/** Specific English framework messages → Thai */
function translate(message: string, status: number): string {
  if (/numeric string is expected/i.test(message)) return 'รหัสอ้างอิงต้องเป็นตัวเลข';
  if (/^Cannot (GET|POST|PATCH|PUT|DELETE)/.test(message)) return 'ไม่พบ API นี้';
  if (/Unexpected token|JSON/i.test(message)) return 'รูปแบบข้อมูล (JSON) ไม่ถูกต้อง';
  // File uploads (multer limits)
  if (/File too large/i.test(message)) return 'ไฟล์มีขนาดใหญ่เกิน 10 MB';
  if (/Too many files|Unexpected field/i.test(message)) return 'แนบไฟล์ได้ครั้งละไม่เกิน 6 ไฟล์';
  return BY_STATUS[status] ?? 'เกิดข้อผิดพลาด กรุณาลองใหม่';
}

/**
 * Every HttpException leaves the API in Thai: messages already written in Thai (our services, the
 * validation pipe) pass through untouched; English defaults from the framework are replaced.
 * The response shape stays { statusCode, message, error } (plus any extra fields such as errorCode).
 */
@Catch(HttpException)
export class ThaiHttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status = exception.getStatus();
    const raw = exception.getResponse();
    const body = (typeof raw === 'string' ? { statusCode: status, message: raw } : { ...raw }) as Record<string, unknown>;

    const msg = body.message;
    if (Array.isArray(msg)) body.message = msg.map((m) => (typeof m === 'string' && !THAI.test(m) ? translate(m, status) : m));
    else if (typeof msg !== 'string' || !THAI.test(msg)) body.message = translate(String(msg ?? ''), status);

    res.status(status).json(body);
  }
}
