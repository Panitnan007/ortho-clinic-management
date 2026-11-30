import { forwardRef, useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { pageOf } from '@/lib/pages'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ─── Brand mark: a simple molar outline, drawn in currentColor ───
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M7.5 3.5c-2.4 0-4 1.9-4 4.6 0 2 .7 3.3 1.3 4.6.6 1.4.8 3 1 4.8.3 2.3.9 3.5 1.9 3.5 1.3 0 1.6-1.7 1.9-3.5.3-1.6.8-2.9 2.4-2.9s2.1 1.3 2.4 2.9c.3 1.8.6 3.5 1.9 3.5 1 0 1.6-1.2 1.9-3.5.2-1.8.4-3.4 1-4.8.6-1.3 1.3-2.6 1.3-4.6 0-2.7-1.6-4.6-4-4.6-1.8 0-2.7 1-4.5 1s-2.7-1-4.5-1Z" />
    </svg>
  )
}

// ─── Button ───
type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 disabled:opacity-60 dark:bg-brand-500 dark:hover:bg-brand-400 dark:text-white',
  secondary:
    'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  ghost: 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800',
}

export function Button({
  variant = 'primary',
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      className={cx(
        'inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-[0.95rem] font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100',
        variants[variant],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

// ─── Form controls ───
const control =
  'block w-full min-w-0 h-10 rounded-md border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 outline-none transition-[border-color,box-shadow] duration-150 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 aria-invalid:border-rose-500 aria-invalid:ring-rose-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cx(control, className)} {...p} />
))
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} rows={3} className={cx(control, 'h-auto py-2', className)} {...p} />
))

export function Field({ label, hint, error, required, children, className }: { label: string; hint?: string; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-rose-600">*</span>}
      </span>
      {children}
      {error ? <span className="mt-1 block text-sm text-rose-600">{error}</span> : hint && <span className="mt-1 block text-sm text-slate-500">{hint}</span>}
    </label>
  )
}

// ─── Layout pieces ───
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx('rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900', className)}>{children}</section>
}

export function CardHeader({ title, actions }: { title: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-200 px-4 py-2 dark:border-slate-800">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
        {typeof title === 'string' && <span className="h-4 w-1 shrink-0 rounded-full bg-(--accent)" aria-hidden />}
        {title}
      </h2>
      {actions}
    </header>
  )
}

/** Page title with the page's icon in its accent colour (see lib/pages.ts). */
export function PageHeader({ title, meta, actions }: { title: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  const { icon: Icon } = pageOf(useLocation().pathname)
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-(--accent)/12 text-(--accent) print:hidden dark:bg-(--accent)/20" aria-hidden>
          <Icon className="size-6" strokeWidth={1.8} />
        </span>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <h1 className="truncate text-[1.6rem] leading-tight font-semibold text-slate-900 dark:text-white">{title}</h1>
          {meta && <span className="text-slate-500">{meta}</span>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

/** Status label with a coloured dot — calmer than filled pills when a table has many rows. */
type Tone = 'gray' | 'blue' | 'green' | 'amber' | 'red'
const dot: Record<Tone, string> = {
  gray: 'bg-slate-400',
  blue: 'bg-brand-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
}
export function Status({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-slate-700 dark:text-slate-300">
      <span className={cx('size-2 rounded-full', dot[tone])} />
      {children}
    </span>
  )
}

const tag: Record<Tone, string> = {
  gray: 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400',
  blue: 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-200',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
  amber: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300',
  red: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300',
}
export function Tag({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('inline-flex items-center gap-1 rounded border px-1.5 py-px text-[0.8rem] font-medium whitespace-nowrap', tag[tone])}>{children}</span>
}

/**
 * First letter for an initials avatar. Thai leading vowels (เ แ โ ใ ไ) are written before the consonant
 * they follow, so skip them: "แก้วมณี" → "ก", "ใจดี" → "จ".
 */
const initialOf = (name = '') => name.trim().replace(/^[เแโใไ]/, '').charAt(0).toUpperCase()

/** Soft avatar tones; a name always gets the same one, so people are easy to tell apart in a list. */
const AVATAR_TONES = [
  'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200',
  'bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200',
  'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-200',
]
const toneOf = (name: string) => AVATAR_TONES[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATAR_TONES.length]

/** Initials avatar — first letter of first name + first letter of last name. */
export function Avatar({ first, last, size = 'md' }: { first: string; last?: string; size?: 'md' | 'lg' }) {
  const initials = initialOf(first) + initialOf(last)
  return (
    <span
      className={cx(
        'grid shrink-0 place-items-center rounded-full font-semibold',
        toneOf(first + (last ?? '')),
        size === 'lg' ? 'size-14 text-xl' : 'size-9 text-sm',
      )}
      aria-hidden
    >
      {initials}
    </span>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cx('flex justify-center py-12 text-slate-400', className)}>
      <Loader2 className="size-6 animate-spin" />
    </div>
  )
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="font-medium text-slate-700 dark:text-slate-300">{title}</p>
      {hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Alert({ tone = 'red', children }: { tone?: 'red' | 'amber'; children: ReactNode }) {
  const cls =
    tone === 'red'
      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
      : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
  return <div role="alert" className={cx('rounded-md border px-3 py-2 text-[0.95rem]', cls)}>{children}</div>
}

// ─── Enter / exit animation helper ───
/**
 * Keeps an element mounted while its exit animation plays.
 * `mounted` – render it at all; `closing` – apply the exit animation classes.
 */
export function usePresence(open: boolean, exitMs = 200) {
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      return
    }
    if (!mounted) return
    setClosing(true)
    const t = setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, exitMs)
    return () => clearTimeout(t)
  }, [open, exitMs, mounted])
  return { mounted, closing }
}

// ─── Modal: bottom sheet on phones, centred dialog from `sm` up ───
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { mounted, closing } = usePresence(open)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!mounted) return null
  // Portal to <body> so no transformed ancestor can turn `fixed` into page-relative positioning
  return createPortal(
    <div
      className={cx(
        'fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4 dark:bg-black/70',
        closing ? 'animate-fade-out' : 'animate-fade-in',
      )}
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white sm:rounded-lg dark:border-slate-800 dark:bg-slate-900',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
          closing ? 'animate-sheet-out sm:animate-pop-out' : 'animate-sheet-in sm:animate-pop-in',
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Grab handle hints that the sheet is a layer over the page (phones only) */}
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" aria-hidden />
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800" aria-label="ปิด">
            <X className="size-5" />
          </button>
        </div>
        {/* Vertical scroll only, no visible bar */}
        <div className="no-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export { cx }
