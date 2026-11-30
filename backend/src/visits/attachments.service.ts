import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { MAX_FILES_PER_VISIT, cleanFileName, detectFileType } from './attachments.rules.js';

/** What the upload parser hands over (memory storage). */
export interface UploadedFileLike {
  originalname: string;
  buffer: Buffer;
  size: number;
}

const attachmentSelect = { id: true, visitId: true, fileName: true, mimeType: true, size: true, createdAt: true } as const;

/**
 * Tooth photos and X-ray films attached to a treatment record. Files live on disk under UPLOAD_DIR with a
 * random name (never the uploaded one); the database keeps the original name, type and size. They are only
 * served through the API, to signed-in staff.
 */
@Injectable()
export class AttachmentsService {
  private readonly dir = resolve(process.env.UPLOAD_DIR ?? 'uploads');

  constructor(private readonly prisma: PrismaService) {}

  async upload(visitId: number, files: UploadedFileLike[], user: AuthUser) {
    if (!files?.length) throw new BadRequestException('กรุณาเลือกไฟล์ที่จะอัปโหลด');
    const visit = await this.editableVisit(visitId, user);

    const existing = await this.prisma.attachment.count({ where: { visitId } });
    if (existing + files.length > MAX_FILES_PER_VISIT) {
      throw new BadRequestException(`แนบไฟล์ได้สูงสุด ${MAX_FILES_PER_VISIT} ไฟล์ต่อการรักษาหนึ่งครั้ง (มีอยู่แล้ว ${existing} ไฟล์)`);
    }

    // Check every file before writing any, so a bad one doesn't leave half an upload behind
    const checked = files.map((f) => {
      const type = detectFileType(f.buffer);
      const fileName = cleanFileName(f.originalname);
      if (!type) throw new BadRequestException(`ไฟล์ "${fileName}" ไม่รองรับ (ใช้ได้เฉพาะ JPG, PNG, WebP หรือ PDF)`);
      return { f, type, fileName };
    });

    await mkdir(this.dir, { recursive: true });
    const created = [];
    for (const { f, type, fileName } of checked) {
      const storedName = `${randomUUID()}.${type.ext}`;
      await writeFile(join(this.dir, storedName), f.buffer);
      created.push(
        await this.prisma.attachment.create({
          data: { visitId: visit.id, fileName, storedName, mimeType: type.mime, size: f.size },
          select: attachmentSelect,
        }),
      );
    }
    return created;
  }

  /** The file's bytes and how to send them. */
  async read(id: number) {
    const a = await this.prisma.attachment.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('ไม่พบไฟล์แนบ');
    try {
      return { meta: a, data: await readFile(join(this.dir, a.storedName)) };
    } catch {
      throw new NotFoundException('ไม่พบไฟล์แนบ (ไฟล์อาจถูกย้ายหรือลบ)');
    }
  }

  async remove(id: number, user: AuthUser) {
    const a = await this.prisma.attachment.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('ไม่พบไฟล์แนบ');
    await this.editableVisit(a.visitId, user);
    await this.prisma.attachment.delete({ where: { id } });
    await unlink(join(this.dir, a.storedName)).catch(() => undefined);
    return { id, fileName: a.fileName };
  }

  /** Same rule as editing the record: the dentist who recorded it, or an admin. */
  private async editableVisit(visitId: number, user: AuthUser) {
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId }, select: { id: true, dentistId: true } });
    if (!visit) throw new NotFoundException('ไม่พบบันทึกการรักษา');
    if (user.role !== Role.ADMIN && visit.dentistId !== user.id) {
      throw new ForbiddenException('แนบหรือลบไฟล์ได้เฉพาะบันทึกการรักษาของตนเอง');
    }
    return visit;
  }
}
