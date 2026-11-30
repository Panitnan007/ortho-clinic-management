export type Role = 'ADMIN' | 'DENTIST' | 'STAFF' | 'PATIENT'

export interface AuthUser {
  id: number
  username: string
  fullName: string
  role: Role
  /** PATIENT accounts only: whose portal this is */
  patientId: number | null
}

export type PlanType = 'METAL' | 'CLEAR' | 'RETAINER'
export type PlanStatus = 'IN_TREATMENT' | 'RETAINER' | 'COMPLETED' | 'CANCELLED'
export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'ARRIVED' | 'NO_SHOW' | 'CANCELLED'

export interface Patient {
  id: number
  hn: string
  firstName: string
  lastName: string
  nickname: string | null
  birthDate: string
  gender: string | null
  phone: string
  email: string | null
  address: string | null
  drugAllergies: string | null
  medicalNotes: string | null
  createdAt: string
  plans?: { id: number; type: PlanType; status: PlanStatus }[]
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface Dentist {
  id: number
  fullName: string
}

export interface PatientRef {
  id: number
  hn: string
  firstName: string
  lastName: string
  nickname: string | null
  phone: string
}

export interface Appointment {
  id: number
  patientId: number
  dentistId: number
  startAt: string
  endAt: string
  status: AppointmentStatus
  reason: string | null
  note: string | null
  cancelReason: string | null
  createdAt: string
  patient: PatientRef
  dentist: Dentist
  /** Set when a treatment record was already written for this appointment */
  visit?: { id: number } | null
  /** Reminders already sent (simulated SMS / e-mail) */
  notifications?: { channel: string; sentAt: string }[]
}

export interface ConflictResult {
  dentist: Appointment[]
  patient: Appointment[]
}

export type InstallmentState = 'PAID' | 'PARTIAL' | 'OVERDUE' | 'UPCOMING' | 'WAIVED'

export interface PlanProgress {
  paid: number
  outstanding: number
  overdueAmount: number
  overdueCount: number
  nextDue: { dueDate: string; amount: number } | null
  paidInstallments: number
}

export interface PlanInstallment {
  id: number
  seq: number
  dueDate: string
  amount: number
  paid: number
  outstanding: number
  state: InstallmentState
}

export interface TreatmentPlan {
  id: number
  patientId: number
  dentistId: number
  type: PlanType
  title: string | null
  totalPrice: number
  downPayment: number
  installmentCount: number
  startDate: string
  estimatedMonths: number
  status: PlanStatus
  note: string | null
  createdAt: string
  patient: PatientRef
  dentist: Dentist
  progress: PlanProgress
  installments?: PlanInstallment[]
}

export interface SchedulePreview {
  downPayment: number
  financed: number
  perInstallment: number
  lastInstallment: number
  firstDueDate: string | null
  lastDueDate: string | null
  schedule: { seq: number; dueDate: string; amount: number }[]
}

export interface Visit {
  id: number
  patientId: number
  planId: number | null
  dentistId: number
  appointmentId: number | null
  nextAppointmentId: number | null
  visitDate: string
  procedures: string
  notes: string | null
  createdAt: string
  updatedAt: string
  patient: Omit<PatientRef, 'phone'>
  dentist: Dentist
  plan: { id: number; type: PlanType; title: string | null; status: PlanStatus } | null
  appointment: { id: number; startAt: string; endAt: string; status: AppointmentStatus; reason: string | null } | null
  nextAppointment: { id: number; startAt: string; endAt: string; status: AppointmentStatus; reason: string | null; dentist: Dentist } | null
  attachments: { id: number; fileName: string; mimeType: string; size: number; createdAt: string }[]
}

// ─── Billing ───

export type PaymentMethod = 'CASH' | 'TRANSFER' | 'CARD'

export interface BalanceSummary {
  billed: number
  paid: number
  outstanding: number
  overdueAmount: number
  overdueCount: number
  nextDue: { dueDate: string; amount: number } | null
}

export interface BillingInstallment {
  id: number
  seq: number
  dueDate: string
  amount: number
  paid: number
  outstanding: number
  state: InstallmentState
}

export interface BillingPlan {
  id: number
  type: PlanType
  title: string | null
  status: PlanStatus
  totalPrice: number
  installmentCount: number
  installments: BillingInstallment[]
}

export interface Charge {
  id: number
  planId: number | null
  description: string
  chargeDate: string
  amount: number
  paid: number
  /** Cancelled charges stay listed but are no longer owed */
  voidedAt: string | null
  voidReason: string | null
}

export interface PaymentRow {
  id: number
  receiptNo: string
  paidAt: string
  amount: number
  method: PaymentMethod
  receivedBy: string | null
  voidedAt: string | null
  voidReason: string | null
  voidedBy: string | null
  /** What the payment settled, e.g. งวดที่ 3/24 */
  items: { label: string; amount: number }[]
}

export interface PatientBilling {
  patient: PatientRef & { phone: string }
  summary: BalanceSummary
  plans: BillingPlan[]
  charges: Charge[]
  payments: PaymentRow[]
}

export interface DueTodayRow {
  kind: 'INSTALLMENT' | 'CHARGE'
  id: number
  label: string
  patient: PatientRef & { phone: string }
  outstanding: number
}

export interface OverdueRow {
  installmentId: number
  seq: number
  installmentCount: number
  planId: number
  planType: PlanType
  patient: PatientRef & { phone: string }
  dueDate: string
  daysOverdue: number
  outstanding: number
}

export interface PaymentListRow {
  id: number
  receiptNo: string
  paidAt: string
  amount: number
  method: PaymentMethod
  note: string | null
  patient: PatientRef & { phone: string }
  receivedBy: { fullName: string } | null
  voidedAt: string | null
}

export interface Receipt {
  id: number
  clinic: { name: string; address: string; phone: string; taxId: string }
  receiptNo: string
  paidAt: string
  patient: PatientRef & { phone: string; address: string | null }
  method: PaymentMethod
  methodLabel: string
  receivedBy: string | null
  note: string | null
  /** Set when the receipt was cancelled */
  voided: { at: string; reason: string; by: string | null } | null
  items: { description: string; dueDate: string; amount: number }[]
  total: number
  outstandingAfter: number
}
