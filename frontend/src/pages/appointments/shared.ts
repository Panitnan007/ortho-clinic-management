import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { AppointmentStatus, Dentist } from '@/lib/types'

export const statusTone: Record<AppointmentStatus, 'amber' | 'blue' | 'green' | 'red' | 'gray'> = {
  PENDING: 'amber',
  CONFIRMED: 'blue',
  ARRIVED: 'green',
  NO_SHOW: 'red',
  CANCELLED: 'gray',
}

/** Calendar event colours per status (background / left accent / text), light and dark. */
export const statusEventClass: Record<AppointmentStatus, string> = {
  PENDING: 'border-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100',
  CONFIRMED: 'border-brand-600 bg-brand-50 text-brand-900 dark:border-brand-400 dark:bg-brand-900/50 dark:text-brand-100',
  ARRIVED: 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-100',
  NO_SHOW: 'border-rose-600 bg-rose-50 text-rose-950 dark:bg-rose-950/60 dark:text-rose-100',
  CANCELLED: 'border-slate-400 bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400',
}

export function useDentists() {
  return useQuery({
    queryKey: ['dentists'],
    queryFn: () => api.get<Dentist[]>('/users/dentists').then((r) => r.data),
    staleTime: 5 * 60_000,
  })
}

export const DURATIONS = [15, 30, 45, 60, 90, 120]

/** 08:00 … 19:45 in 15-minute steps — a select is easier than a time picker on phones */
export const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => {
  const m = 8 * 60 + i * 15
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})

export const CLINIC_HOURS = { start: '08:00', end: '20:00' }
