export type Role = 'ADMIN' | 'DENTIST' | 'STAFF'

export interface AuthUser {
  id: number
  username: string
  fullName: string
  role: Role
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
}

export interface ConflictResult {
  dentist: Appointment[]
  patient: Appointment[]
}
