import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '@/lib/api'
import { dayjs } from '@/lib/format'
import type { Patient } from '@/lib/types'
import { Alert, Button, Field, Input, Modal, Textarea } from '@/components/ui'
import { Select } from '@/components/Select'
import { DatePicker } from '@/components/DatePicker'

const schema = z.object({
  firstName: z.string().trim().min(1, 'กรุณากรอกชื่อ'),
  lastName: z.string().trim().min(1, 'กรุณากรอกนามสกุล'),
  nickname: z.string().trim().optional(),
  birthDate: z
    .string()
    .min(1, 'กรุณาเลือกวันเกิด')
    .refine((d) => !dayjs(d).isAfter(dayjs()), 'วันเกิดต้องไม่เกินวันนี้'),
  gender: z.enum(['', 'M', 'F', 'OTHER']).optional(),
  phone: z.string().trim().regex(/^0\d{1,2}-?\d{3}-?\d{4}$/, 'รูปแบบเบอร์โทรไม่ถูกต้อง เช่น 081-234-5678'),
  email: z.union([z.literal(''), z.email('อีเมลไม่ถูกต้อง')]).optional(),
  address: z.string().optional(),
  drugAllergies: z.string().optional(),
  medicalNotes: z.string().optional(),
})
type FormValues = z.infer<typeof schema>

const toForm = (p?: Patient | null): FormValues => ({
  firstName: p?.firstName ?? '',
  lastName: p?.lastName ?? '',
  nickname: p?.nickname ?? '',
  birthDate: p ? dayjs(p.birthDate).format('YYYY-MM-DD') : '',
  gender: (p?.gender as FormValues['gender']) ?? '',
  phone: p?.phone ?? '',
  email: p?.email ?? '',
  address: p?.address ?? '',
  drugAllergies: p?.drugAllergies ?? '',
  medicalNotes: p?.medicalNotes ?? '',
})

/** Empty optional strings are sent as undefined (create) so the API stores NULL. */
const toPayload = (v: FormValues) =>
  Object.fromEntries(Object.entries(v).map(([k, val]) => [k, val === '' ? undefined : val]))

export function PatientFormModal({ open, onClose, patient, onSaved }: { open: boolean; onClose: () => void; patient?: Patient | null; onSaved?: (p: Patient) => void }) {
  const qc = useQueryClient()
  const isEdit = !!patient
  const { register, control, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm(patient) })

  useEffect(() => {
    if (open) reset(toForm(patient))
  }, [open, patient, reset])

  const save = useMutation({
    mutationFn: (v: FormValues) =>
      isEdit
        ? api.patch<Patient>(`/patients/${patient!.id}`, toPayload(v)).then((r) => r.data)
        : api.post<Patient>('/patients', toPayload(v)).then((r) => r.data),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['patients'] })
      qc.invalidateQueries({ queryKey: ['patient', p.id] })
      onSaved?.(p)
      onClose()
    },
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `แก้ไขข้อมูลคนไข้ ${patient!.hn}` : 'ลงทะเบียนคนไข้ใหม่'}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button form="patient-form" type="submit" loading={save.isPending}>บันทึก</Button>
        </>
      }
    >
      <form id="patient-form" onSubmit={handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2">
        {save.isError && <div className="sm:col-span-2"><Alert>{errorMessage(save.error)}</Alert></div>}
        <Field label="ชื่อ" required error={errors.firstName?.message}>
          <Input {...register('firstName')} aria-invalid={!!errors.firstName} />
        </Field>
        <Field label="นามสกุล" required error={errors.lastName?.message}>
          <Input {...register('lastName')} aria-invalid={!!errors.lastName} />
        </Field>
        <Field label="ชื่อเล่น">
          <Input {...register('nickname')} />
        </Field>
        <Field label="วันเกิด" required error={errors.birthDate?.message}>
          <Controller
            name="birthDate"
            control={control}
            render={({ field }) => (
              <DatePicker name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur} max={dayjs().format('YYYY-MM-DD')} format="D MMMM BBBB" placeholder="เลือกวันเกิด" emptyView="years" aria-label="วันเกิด" aria-invalid={!!errors.birthDate} />
            )}
          />
        </Field>
        <Field label="เพศ">
          <Controller
            name="gender"
            control={control}
            render={({ field }) => (
              <Select name={field.name} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value)} aria-label="เพศ">
                <option value="">ไม่ระบุ</option>
                <option value="M">ชาย</option>
                <option value="F">หญิง</option>
                <option value="OTHER">อื่น ๆ</option>
              </Select>
            )}
          />
        </Field>
        <Field label="เบอร์โทร" required error={errors.phone?.message}>
          <Input {...register('phone')} inputMode="tel" placeholder="081-234-5678" aria-invalid={!!errors.phone} />
        </Field>
        <Field label="อีเมล" error={errors.email?.message} className="sm:col-span-2">
          <Input type="email" {...register('email')} aria-invalid={!!errors.email} />
        </Field>
        <Field label="ที่อยู่" className="sm:col-span-2">
          <Textarea rows={2} {...register('address')} />
        </Field>
        <Field label="ประวัติแพ้ยา" className="sm:col-span-2">
          <Input {...register('drugAllergies')} placeholder="เว้นว่างหากไม่มี เช่น Penicillin, Aspirin" />
        </Field>
        <Field label="โรคประจำตัว / หมายเหตุทางการแพทย์" className="sm:col-span-2">
          <Textarea rows={2} {...register('medicalNotes')} />
        </Field>
      </form>
    </Modal>
  )
}
