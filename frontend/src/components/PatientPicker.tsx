import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, X } from 'lucide-react'
import { api } from '@/lib/api'
import { fmtPhone } from '@/lib/format'
import type { Paginated, Patient, PatientRef } from '@/lib/types'
import { Avatar, Input, cx } from './ui'

/** Search-as-you-type patient selector (HN, name or phone). Keyboard: ↑ ↓ Enter Esc. */
export function PatientPicker({
  value,
  onChange,
  disabled,
  invalid,
}: {
  value: PatientRef | null
  onChange: (p: PatientRef | null) => void
  disabled?: boolean
  invalid?: boolean
}) {
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const onDown = (e: MouseEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const { data, isFetching } = useQuery({
    queryKey: ['patients', 'picker', debounced],
    queryFn: () => api.get<Paginated<Patient>>('/patients', { params: { q: debounced, pageSize: 8 } }).then((r) => r.data.items),
    enabled: open && debounced.length > 0,
  })
  const results = data ?? []

  const pick = (p: PatientRef) => {
    onChange(p)
    setQ('')
    setOpen(false)
  }

  if (value) {
    return (
      <div className="flex h-12 items-center gap-2.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 dark:border-slate-700 dark:bg-slate-800/50">
        <Avatar first={value.firstName} last={value.lastName} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-medium">
            {value.firstName} {value.lastName}
            {value.nickname && <span className="font-normal text-slate-500"> ({value.nickname})</span>}
          </p>
          <p className="num text-sm text-slate-500">
            <span className="font-mono">{value.hn}</span> · {fmtPhone(value.phone)}
          </p>
        </div>
        {!disabled && (
          <button type="button" onClick={() => onChange(null)} className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700" aria-label="เปลี่ยนคนไข้">
            <X className="size-4" />
          </button>
        )}
      </div>
    )
  }

  return (
    <div ref={boxRef} className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
      <Input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-invalid={invalid}
        value={q}
        disabled={disabled}
        placeholder="พิมพ์ชื่อ เบอร์โทร หรือ HN"
        className="pl-9"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((i) => Math.min(i + 1, results.length - 1))
          else if (e.key === 'ArrowUp') setActive((i) => Math.max(i - 1, 0))
          else if (e.key === 'Enter' && results[active]) {
            e.preventDefault()
            pick(results[active])
          } else if (e.key === 'Escape') setOpen(false)
          else return
          e.preventDefault()
        }}
      />
      {open && debounced && (
        <ul id={listId} role="listbox" className="no-scrollbar absolute inset-x-0 top-full z-20 mt-1 max-h-72 animate-fade-in overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-slate-500">{isFetching ? 'กำลังค้นหา…' : 'ไม่พบคนไข้'}</li>
          ) : (
            results.map((p, i) => (
              <li
                key={p.id}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(p)
                }}
                className={cx('flex cursor-pointer items-center gap-2.5 px-3 py-2', i === active && 'bg-brand-50 dark:bg-slate-800')}
              >
                <Avatar first={p.firstName} last={p.lastName} />
                <div className="min-w-0 leading-tight">
                  <p className="truncate">
                    {p.firstName} {p.lastName}
                    {p.nickname && <span className="text-slate-500"> ({p.nickname})</span>}
                  </p>
                  <p className="num text-sm text-slate-500">
                    <span className="font-mono">{p.hn}</span> · {fmtPhone(p.phone)}
                  </p>
                </div>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
