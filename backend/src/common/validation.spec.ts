import 'reflect-metadata';
import { plainToInstance, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested, validate } from 'class-validator';
import { thaiMessages } from './validation.js';

class ChargeIn {
  @IsString() @IsNotEmpty() @MaxLength(200) description: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1_000_000) amount: number;
}
class VisitIn {
  @IsInt() @Min(1) patientId: number;
  @IsString() @IsNotEmpty() procedures: string;
  @Matches(/^0\d{8,9}$/, { message: 'รูปแบบเบอร์โทรไม่ถูกต้อง เช่น 0812345678' }) phone: string;
  @IsOptional() @ValidateNested({ each: true }) @Type(() => ChargeIn) charges?: ChargeIn[];
}

const check = async (body: object) => thaiMessages(await validate(plainToInstance(VisitIn, body), { whitelist: true, forbidNonWhitelisted: true }));

describe('thaiMessages', () => {
  it('translates by constraint and field label, numbers included', async () => {
    const m = await check({ patientId: 0, procedures: '', phone: '0812345678' });
    expect(m).toContain('คนไข้ต้องไม่น้อยกว่า 1');
    expect(m).toContain('กรุณากรอกหัตถการ');
  });

  it('keeps a message already written in Thai', async () => {
    const m = await check({ patientId: 1, procedures: 'ปรับลวด', phone: '12' });
    expect(m).toEqual(['รูปแบบเบอร์โทรไม่ถูกต้อง เช่น 0812345678']);
  });

  it('names the item for nested arrays', async () => {
    const m = await check({ patientId: 1, procedures: 'x', phone: '0812345678', charges: [{ description: 'ถอนฟัน', amount: 2_000_000 }] });
    expect(m).toEqual(['จำนวนเงิน (ค่าใช้จ่าย รายการที่ 1)ต้องไม่เกิน 1,000,000']);
  });

  it('reports unknown fields', async () => {
    const m = await check({ patientId: 1, procedures: 'x', phone: '0812345678', hacker: true });
    expect(m).toEqual(['ไม่รู้จักข้อมูล "hacker"']);
  });
});
