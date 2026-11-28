/** Printed on receipts. Override with environment variables in production. */
export const CLINIC = {
  name: process.env.CLINIC_NAME ?? 'OrthoCare คลินิกทันตกรรมจัดฟัน',
  address: process.env.CLINIC_ADDRESS ?? '123 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพฯ 10110',
  phone: process.env.CLINIC_PHONE ?? '02-123-4567',
  taxId: process.env.CLINIC_TAX_ID ?? '0105500000000',
};

export const PLAN_TYPE_LABEL: Record<string, string> = {
  METAL: 'จัดฟันแบบโลหะ',
  CLEAR: 'จัดฟันแบบใส',
  RETAINER: 'รีเทนเนอร์',
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: 'เงินสด',
  TRANSFER: 'โอนเงิน',
  CARD: 'บัตรเครดิต/เดบิต',
};
