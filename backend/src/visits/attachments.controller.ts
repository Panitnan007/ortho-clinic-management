import { Controller, Delete, Get, Param, ParseIntPipe, Post, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { Response } from 'express';
import { Role } from '../generated/prisma/enums.js';
import { Roles } from '../auth/roles.js';
import type { AuthUser } from '../auth/auth.types.js';
import { AttachmentsService, type UploadedFileLike } from './attachments.service.js';
import { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from './attachments.rules.js';

@ApiTags('Visits')
@ApiBearerAuth()
@Controller()
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  /**
   * Attach tooth photos / X-ray films to a treatment record: field `files`, up to 6 files of 10 MB,
   * JPG / PNG / WebP / PDF (checked by content). The recording dentist or an admin.
   */
  @Roles(Role.ADMIN, Role.DENTIST)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } } })
  @Post('visits/:id/attachments')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES_PER_UPLOAD, { limits: { fileSize: MAX_FILE_BYTES } }))
  upload(@Param('id', ParseIntPipe) visitId: number, @UploadedFiles() files: UploadedFileLike[], @CurrentUser() user: AuthUser) {
    return this.attachments.upload(visitId, files, user);
  }

  /** The file itself (shown inline: images in the browser, PDFs in its viewer). Any signed-in staff. */
  @Get('attachments/:id')
  async file(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const { meta, data } = await this.attachments.read(id);
    res.set({
      'Content-Type': meta.mimeType,
      'Content-Length': String(data.length),
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(meta.fileName)}`,
      // Medical images: never cached by shared proxies; never sniffed into another type
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  }

  /** Remove an attachment (the recording dentist or an admin). */
  @Roles(Role.ADMIN, Role.DENTIST)
  @Delete('attachments/:id')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.attachments.remove(id, user);
  }
}
