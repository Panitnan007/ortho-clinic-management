import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CounterService } from '../prisma/counter.service.js';
import type { CreatePatientDto, SearchPatientsQuery, UpdatePatientDto } from './patients.dto.js';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly counters: CounterService,
  ) {}

  async search({ q, page, pageSize }: SearchPatientsQuery) {
    const where = this.searchWhere(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.patient.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          plans: {
            where: { status: { in: ['IN_TREATMENT', 'RETAINER'] } },
            select: { id: true, type: true, status: true },
          },
        },
      }),
      this.prisma.patient.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async findOne(id: number) {
    const patient = await this.prisma.patient.findUnique({ where: { id } });
    if (!patient) throw new NotFoundException('ไม่พบข้อมูลคนไข้');
    return patient;
  }

  async create({ confirmDuplicate, ...dto }: CreatePatientDto) {
    const phone = normalizePhone(dto.phone);
    if (!confirmDuplicate) {
      const duplicates = await this.possibleDuplicates(phone, dto.firstName, dto.lastName);
      if (duplicates.length) {
        throw new ConflictException({
          message: `พบคนไข้ที่อาจเป็นคนเดียวกัน ${duplicates.length} ราย (เบอร์โทรหรือชื่อ-นามสกุลตรงกัน)`,
          errorCode: 'DUPLICATE_PATIENT',
          duplicates,
        });
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const hn = await this.counters.nextHn(tx);
      return tx.patient.create({
        data: { ...dto, hn, phone, birthDate: new Date(dto.birthDate) },
      });
    });
  }

  /** Same phone number, or the same first + last name (ignoring case and surrounding spaces). */
  private possibleDuplicates(phone: string, firstName: string, lastName: string) {
    return this.prisma.patient.findMany({
      where: {
        OR: [
          { phone },
          {
            firstName: { equals: firstName.trim(), mode: 'insensitive' },
            lastName: { equals: lastName.trim(), mode: 'insensitive' },
          },
        ],
      },
      select: { id: true, hn: true, firstName: true, lastName: true, nickname: true, phone: true, birthDate: true },
      orderBy: { id: 'asc' },
      take: 5,
    });
  }

  async update(id: number, dto: UpdatePatientDto) {
    await this.findOne(id);
    return this.prisma.patient.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.phone ? { phone: normalizePhone(dto.phone) } : {}),
        ...(dto.birthDate ? { birthDate: new Date(dto.birthDate) } : {}),
      },
    });
  }

  private searchWhere(q?: string): Prisma.PatientWhereInput {
    const term = q?.trim();
    if (!term) return {};
    const digits = term.replace(/\D/g, '');
    const words = term.split(/\s+/);
    return {
      OR: [
        { hn: { contains: term, mode: 'insensitive' } },
        { firstName: { contains: term, mode: 'insensitive' } },
        { lastName: { contains: term, mode: 'insensitive' } },
        { nickname: { contains: term, mode: 'insensitive' } },
        ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
        // "สมชาย ใจดี" → first name + last name
        ...(words.length >= 2
          ? [{
              AND: [
                { firstName: { contains: words[0], mode: 'insensitive' as const } },
                { lastName: { contains: words.slice(1).join(' '), mode: 'insensitive' as const } },
              ],
            }]
          : []),
      ],
    };
  }
}

/** Store phones as digits only so search by "0812345678" or "081-234-5678" both match. */
function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}
