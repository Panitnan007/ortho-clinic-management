import { api } from '@/lib/api'
import type { Visit } from '@/lib/types'

/** Same limits as the API (backend/src/visits/attachments.rules.ts) */
export const MAX_FILE_MB = 10
export const MAX_FILES_PER_UPLOAD = 6
export const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'

type Attachment = Visit['attachments'][number]

/** URL the browser can open directly (the session cookie authorises it) */
export const attachmentUrl = (id: number) => `${api.defaults.baseURL}/attachments/${id}`

/** Sends files to a saved treatment record. */
export function uploadAttachments(visitId: number, files: File[]) {
  const body = new FormData()
  for (const f of files) body.append('files', f)
  return api.post<Attachment[]>(`/visits/${visitId}/attachments`, body).then((r) => r.data)
}

