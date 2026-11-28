import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';

/** Maps database errors to meaningful HTTP responses instead of a generic 500. */
@Catch(Prisma.PrismaClientKnownRequestError, Prisma.PrismaClientUnknownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(
    error: Prisma.PrismaClientKnownRequestError | Prisma.PrismaClientUnknownRequestError,
    host: ArgumentsHost,
  ) {
    const res = host.switchToHttp().getResponse<Response>();
    const [status, message] = this.map(error);
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) this.logger.error(error.message);
    res.status(status).json({ statusCode: status, message });
  }

  private map(error: Prisma.PrismaClientKnownRequestError | Prisma.PrismaClientUnknownRequestError): [number, string] {
    // The EXCLUDE constraint is the last line of defence against double booking under concurrent requests.
    if (error.message.includes('appointments_no_overlap')) {
      return [HttpStatus.CONFLICT, 'ทันตแพทย์มีนัดหมายอื่นในช่วงเวลานี้แล้ว'];
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      switch (error.code) {
        case 'P2002':
          return [HttpStatus.CONFLICT, 'ข้อมูลนี้มีอยู่ในระบบแล้ว'];
        case 'P2025':
          return [HttpStatus.NOT_FOUND, 'ไม่พบข้อมูลที่ต้องการ'];
        case 'P2003':
          return [HttpStatus.BAD_REQUEST, 'ข้อมูลอ้างอิงไม่ถูกต้อง'];
      }
    }
    return [HttpStatus.INTERNAL_SERVER_ERROR, 'เกิดข้อผิดพลาดภายในระบบ'];
  }
}
