import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { RESPONSE_EXAMPLES } from './swagger-examples.js';

const DESCRIPTION = `
API ระบบบริหารงานคลินิกจัดฟัน (OrthoCare)

**เริ่มต้น**
1. \`POST /api/auth/login\` ด้วยบัญชีทดสอบ เช่น \`admin\` / \`password123\` (มี \`dentist1\`, \`dentist2\`, \`staff\` ด้วย)
2. กด **Authorize** แล้ววาง \`accessToken\` ที่ได้

**ข้อตกลง**
- เงินเป็นบาท ทศนิยมไม่เกิน 2 ตำแหน่ง (ฐานข้อมูล DECIMAL(12,2), คำนวณภายในเป็นสตางค์)
- วันที่ไม่มีเวลา (วันเกิด, วันครบกำหนด) เป็น \`YYYY-MM-DD\`; เวลานัดเป็น ISO 8601 UTC
- "วันนี้" / "เกินกำหนด" คิดตามเวลาไทย (Asia/Bangkok)
- สิทธิ์ตามบทบาทบังคับที่ API — เรียก endpoint ที่ไม่มีสิทธิ์จะได้ 403
- error ทุกตัวเป็นภาษาไทย รูปแบบ \`{ statusCode, message, error }\` (\`message\` เป็น array เมื่อข้อมูลไม่ผ่าน validation)
`.trim();

const TAGS: [string, string][] = [
  ['Auth', 'เข้าสู่ระบบ / ผู้ใช้ปัจจุบัน'],
  ['Users', 'จัดการบัญชีผู้ใช้ (Admin) และรายชื่อทันตแพทย์'],
  ['Patients', 'ทะเบียนคนไข้ — HN ออกอัตโนมัติ, ค้นหาด้วยชื่อ/เบอร์/HN'],
  ['Appointments', 'นัดหมาย — กันนัดชนด้วย EXCLUDE constraint (409 เมื่อชน)'],
  ['Treatment plans', 'แผนการรักษาและตารางผ่อน (งวด 0 = เงินดาวน์)'],
  ['Visits', 'บันทึกการรักษา + ค่าใช้จ่าย + นัดครั้งถัดไป ใน transaction เดียว'],
  ['Billing', 'ยอดค้าง, ค่าใช้จ่ายเพิ่มเติม, รับชำระ (ตัดยอดเก่าสุดก่อน), ใบเสร็จ'],
  ['Dashboard', 'ตัวเลขหน้าแรก'],
  ['Notifications', 'จำลองการแจ้งเตือนนัด (SMS / อีเมล) — บันทึกและ log แทนการส่งจริง, ส่งอัตโนมัติทุกวันหลัง 18:00'],
  ['Patient portal', 'พอร์ทัลคนไข้ — คนไข้ดูนัดหมายและยอดคงเหลือของตัวเองเท่านั้น (บทบาท PATIENT)'],
  ['Audit', 'ประวัติการใช้งาน — ใครทำอะไร เมื่อไร (เฉพาะผู้ดูแลระบบ, แก้ไข/ลบไม่ได้)'],
];

/** Writes that answer with the same shape as a read we have an example for */
const SAME_AS: Record<string, string> = {
  'POST /api/patients': 'GET /api/patients/{id}',
  'PATCH /api/patients/{id}': 'GET /api/patients/{id}',
  'POST /api/treatment-plans': 'GET /api/treatment-plans/{id}',
  'PATCH /api/treatment-plans/{id}': 'GET /api/treatment-plans/{id}',
  'PATCH /api/treatment-plans/{id}/status': 'GET /api/treatment-plans/{id}',
  'POST /api/payments': 'GET /api/payments/{id}/receipt',
};

const error = (statusCode: number, error: string, message: string | string[]) => ({
  description: Array.isArray(message) ? message.join(', ') : message,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' }, example: { statusCode, message, error } } },
});

/**
 * Adds what decorators can't express cheaply: the shared error shape, 400/401/403 on every secured route,
 * 404 on routes with an id, and real example responses for endpoints that return plain objects.
 */
function enrich(doc: OpenAPIObject): OpenAPIObject {
  doc.components ??= {};
  doc.components.schemas = {
    ...doc.components.schemas,
    ErrorResponse: {
      type: 'object',
      properties: {
        statusCode: { type: 'integer', example: 400 },
        message: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], example: 'กรุณากรอกชื่อ' },
        error: { type: 'string', example: 'Bad Request' },
      },
    },
  };

  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item) as [string, { responses?: Record<string, unknown>; security?: unknown[]; requestBody?: unknown; parameters?: unknown[] }][]) {
      if (!op || typeof op !== 'object' || !('responses' in op)) continue;
      const r = (op.responses ??= {});
      const secured = !!op.security?.length;
      const takesInput = !!op.requestBody || !!op.parameters?.length;

      if (takesInput && !r['400']) r['400'] = error(400, 'Bad Request', ['กรุณากรอกชื่อ', 'จำนวนเงินต้องไม่น้อยกว่า 0.01']);
      if (secured && !r['401']) r['401'] = error(401, 'Unauthorized', 'กรุณาเข้าสู่ระบบ หรือเซสชันหมดอายุแล้ว');
      if (secured && !r['403']) r['403'] = error(403, 'Forbidden', 'คุณไม่มีสิทธิ์ใช้งานส่วนนี้');
      if (path === '/api/auth/login' && !r['401']) r['401'] = error(401, 'Unauthorized', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      if (path.includes('{') && !r['404']) r['404'] = error(404, 'Not Found', 'ไม่พบข้อมูลที่ต้องการ');

      const key = `${method.toUpperCase()} ${path}`;
      const example = RESPONSE_EXAMPLES[key] ?? (SAME_AS[key] ? RESPONSE_EXAMPLES[SAME_AS[key]] : undefined);
      if (example !== undefined) {
        const okCode = Object.keys(r).find((c) => c.startsWith('2')) ?? '200';
        const ok = (r[okCode] ??= { description: 'OK' }) as { content?: Record<string, { schema?: unknown; example?: unknown }> };
        ok.content ??= { 'application/json': {} };
        const json = (ok.content['application/json'] ??= {});
        json.example = example;
        json.schema ??= { type: Array.isArray(example) ? 'array' : 'object' };
      }
    }
  }
  return doc;
}

export function setupSwagger(app: INestApplication) {
  const builder = new DocumentBuilder()
    .setTitle('OrthoCare — Orthodontic Clinic API')
    .setDescription(DESCRIPTION)
    .setVersion('1.0')
    .addBearerAuth();
  for (const [name, description] of TAGS) builder.addTag(name, description);

  SwaggerModule.setup('api/docs', app, () => enrich(SwaggerModule.createDocument(app, builder.build())), {
    jsonDocumentUrl: 'api/docs-json',
    customSiteTitle: 'OrthoCare API',
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none', displayRequestDuration: true },
  });
}
