import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileText, ImagePlus, Loader2, X } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import type { Visit } from '@/lib/types'
import { cx } from '@/components/ui'
import { toast } from '@/components/toast'

/** Same limits as the API (backend/src/visits/attachments.rules.ts) */
export const MAX_FILE_MB = 10
export const MAX_FILES_PER_UPLOAD = 6
const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'

type Attachment = Visit['attachments'][number]

/** URL the browser can open directly (the session cookie authorises it) */
export const attachmentUrl = (id: number) => `${api.defaults.baseURL}/attachments/${id}`

const fmtSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** Keeps only files the API will accept, with a toast for each one left out. */
function acceptable(files: File[], room: number): File[] {
  const ok: File[] = []
  for (const f of files) {
    if (!ACCEPT.split(',').includes(f.type)) toast.error(`"${f.name}" ไม่รองรับ (ใช้ได้เฉพาะ JPG, PNG, WebP หรือ PDF)`)
    else if (f.size > MAX_FILE_MB * 1024 * 1024) toast.error(`"${f.name}" ใหญ่เกิน ${MAX_FILE_MB} MB`)
    else if (ok.length >= room) {
      toast.error(`แนบได้ครั้งละไม่เกิน ${MAX_FILES_PER_UPLOAD} ไฟล์`)
      break
    } else ok.push(f)
  }
  return ok
}

/** Sends files to a saved treatment record. */
export function uploadAttachments(visitId: number, files: File[]) {
  const body = new FormData()
  for (const f of files) body.append('files', f)
  return api.post<Attachment[]>(`/visits/${visitId}/attachments`, body).then((r) => r.data)
}

function Thumb({ src, pdf, name, size, onRemove, href, busy }: { src?: string; pdf: boolean; name: string; size: number; onRemove?: () => void; href?: string; busy?: boolean }) {
  const body = (
    <>
      <span className="grid aspect-square place-items-center overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
        {pdf || !src ? <FileText className="size-8 text-slate-400" /> : <img src={src} alt={name} loading="lazy" className="size-full object-cover" />}
      </span>
      <span className="mt-1 block truncate text-[0.8rem] text-slate-600 dark:text-slate-300" title={name}>
        {name}
      </span>
      <span className="num block text-[0.75rem] text-slate-400">{fmtSize(size)}</span>
    </>
  )
  return (
    <li className="relative animate-row-in">
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="block rounded-md transition-opacity hover:opacity-90" title={`เปิด ${name}`}>
          {body}
        </a>
      ) : (
        body
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-slate-900/75 text-white shadow transition-colors hover:bg-rose-600 disabled:opacity-60"
          aria-label={`เอา ${name} ออก`}
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
        </button>
      )}
    </li>
  )
}

function AddButton({ onPick, disabled, label = 'เพิ่มภาพ / ไฟล์' }: { onPick: (files: File[]) => void; disabled?: boolean; label?: string }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className="grid aspect-square w-full place-items-center rounded-md border-2 border-dashed border-slate-300 text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-700 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800/60 dark:hover:text-brand-300"
      >
        <span className="flex flex-col items-center gap-1 px-1 text-center text-sm">
          {disabled ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
          {label}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          onPick([...(e.target.files ?? [])])
          e.target.value = '' // picking the same file again still fires
        }}
      />
    </li>
  )
}

const grid = 'grid grid-cols-3 gap-3 sm:grid-cols-5'

/**
 * Photos / X-rays chosen while recording a visit. They are sent right after the record is saved
 * (a file needs a record to belong to).
 */
export function PendingAttachments({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  // Preview URLs for the chosen images, released when they change or the form closes
  const previews = useMemo(() => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined)), [files])
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews])

  return (
    <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
      <p className="font-medium">ภาพถ่ายฟัน / ฟิล์ม X-ray</p>
      <p className="text-sm text-slate-500">
        JPG, PNG, WebP หรือ PDF ไฟล์ละไม่เกิน {MAX_FILE_MB} MB ครั้งละไม่เกิน {MAX_FILES_PER_UPLOAD} ไฟล์ · บนมือถือถ่ายจากกล้องได้เลย
      </p>
      <ul className={cx(grid, 'mt-3')}>
        {files.map((f, i) => (
          <Thumb key={`${f.name}-${f.size}-${i}`} src={previews[i]} pdf={f.type === 'application/pdf'} name={f.name} size={f.size} onRemove={() => onChange(files.filter((_, j) => j !== i))} />
        ))}
        {files.length < MAX_FILES_PER_UPLOAD && <AddButton onPick={(picked) => onChange([...files, ...acceptable(picked, MAX_FILES_PER_UPLOAD - files.length)])} />}
      </ul>
    </div>
  )
}

/** Files already attached to a saved record; the recording dentist or an admin can add and remove. */
export function AttachmentGallery({ visit, canEdit }: { visit: Visit; canEdit: boolean }) {
  const qc = useQueryClient()
  const [removing, setRemoving] = useState<number | null>(null)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['visit', visit.id] })
    qc.invalidateQueries({ queryKey: ['visits'] })
  }

  const upload = useMutation({
    mutationFn: (files: File[]) => uploadAttachments(visit.id, files),
    onSuccess: (added) => {
      toast.success(`แนบไฟล์แล้ว ${added.length} ไฟล์`)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/attachments/${id}`),
    onMutate: (id) => setRemoving(id),
    onSuccess: () => {
      toast.success('ลบไฟล์แล้ว')
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setRemoving(null),
  })

  const items = visit.attachments
  if (!items.length && !canEdit) return null

  return (
    <section className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <p className="text-sm text-slate-500">ภาพถ่ายฟัน / ฟิล์ม X-ray {items.length > 0 && <span className="num">({items.length})</span>}</p>
      {items.length === 0 && <p className="mt-0.5 text-slate-400">ยังไม่มีไฟล์แนบ</p>}
      <ul className={cx(grid, 'mt-2')}>
        {items.map((a) => (
          <Thumb
            key={a.id}
            src={attachmentUrl(a.id)}
            href={attachmentUrl(a.id)}
            pdf={a.mimeType === 'application/pdf'}
            name={a.fileName}
            size={a.size}
            busy={removing === a.id}
            onRemove={canEdit ? () => window.confirm(`ลบไฟล์ "${a.fileName}" ?`) && remove.mutate(a.id) : undefined}
          />
        ))}
        {canEdit && <AddButton disabled={upload.isPending} onPick={(picked) => { const ok = acceptable(picked, MAX_FILES_PER_UPLOAD); if (ok.length) upload.mutate(ok) }} />}
      </ul>
    </section>
  )
}
