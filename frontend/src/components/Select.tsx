import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

interface Opt {
  value: string
  label: ReactNode
  text: string
  disabled?: boolean
}

type OptionProps = { value?: string | number; children?: ReactNode; disabled?: boolean }

/** Reads <option> children, so call sites look exactly like a native <select>. */
function readOptions(children: ReactNode): Opt[] {
  return Children.toArray(children)
    .filter((c): c is ReactElement<OptionProps> => isValidElement(c) && c.type === 'option')
    .map((c) => {
      const label = c.props.children
      const text = Children.toArray(label).join('')
      return { value: String(c.props.value ?? text), label, text, disabled: c.props.disabled }
    })
}

/**
 * Styled replacement for <select>: themed list, check mark on the chosen item, opens upward when there's no
 * room below, keyboard support (↑ ↓ Home End Enter Esc, type-ahead like "17" → 17:00).
 * `onChange` receives `{ target: { value } }`, so existing `e.target.value` handlers keep working.
 */
export function Select({
  value,
  onChange,
  children,
  className,
  disabled,
  name,
  id,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
}: {
  value: string | number
  onChange: (e: { target: { value: string; name?: string } }) => void
  children: ReactNode
  className?: string
  disabled?: boolean
  name?: string
  id?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
}) {
  const options = readOptions(children)
  const current = String(value)
  const selectedIndex = options.findIndex((o) => o.value === current)
  const selected = options[selectedIndex]

  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number; up: boolean } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typeahead = useRef({ text: '', at: 0 })
  const listId = useId()

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect()
    if (!r) return
    const gap = 6
    const below = window.innerHeight - r.bottom - gap - 8
    const above = r.top - gap - 8
    const want = Math.min(288, options.length * 40 + 8)
    const up = below < Math.min(want, 200) && above > below
    setPos({
      top: up ? r.top - gap : r.bottom + gap,
      left: Math.min(r.left, window.innerWidth - Math.max(r.width, 176) - 8),
      width: Math.max(r.width, 176),
      maxHeight: Math.max(120, Math.min(288, up ? above : below)),
      up,
    })
  }, [options.length])

  const openList = () => {
    if (disabled) return
    setActive(Math.max(0, selectedIndex))
    place()
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }
  const choose = (i: number) => {
    const o = options[i]
    if (!o || o.disabled) return
    if (o.value !== current) onChange({ target: { value: o.value, name } })
    close()
  }

  // Follow the trigger while the page or a modal scrolls; close if it leaves the screen
  useEffect(() => {
    if (!open) return
    const onMove = () => place()
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!triggerRef.current?.contains(t) && !listRef.current?.contains(t)) close(false)
    }
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
      document.removeEventListener('mousedown', onDown)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, place])

  // Focus the list and bring the chosen option into view (centred) when opening
  useLayoutEffect(() => {
    if (!open) return
    listRef.current?.focus({ preventScroll: true })
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${Math.max(0, selectedIndex)}"]`)
    el?.scrollIntoView({ block: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const move = (from: number, step: number) => {
    let i = from
    for (let n = 0; n < options.length; n++) {
      i = Math.min(options.length - 1, Math.max(0, i + step))
      if (!options[i]?.disabled) return i
    }
    return from
  }

  function onListKey(e: KeyboardEvent) {
    // keep Esc from also closing a surrounding modal
    e.nativeEvent.stopPropagation()
    switch (e.key) {
      case 'ArrowDown':
        setActive((i) => move(i, 1))
        break
      case 'ArrowUp':
        setActive((i) => move(i, -1))
        break
      case 'Home':
        setActive(move(-1, 1))
        break
      case 'End':
        setActive(move(options.length, -1))
        break
      case 'Enter':
      case ' ':
        choose(active)
        break
      case 'Escape':
        close()
        break
      case 'Tab':
        close(false)
        return
      default:
        if (e.key.length === 1) {
          const now = Date.now()
          const t = typeahead.current
          t.text = now - t.at > 700 ? e.key : t.text + e.key
          t.at = now
          const hit = options.findIndex((o) => !o.disabled && o.text.toLowerCase().startsWith(t.text.toLowerCase()))
          if (hit >= 0) setActive(hit)
        }
        return
    }
    e.preventDefault()
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
            e.preventDefault()
            openList()
          }
        }}
        className={cx(
          'flex w-full min-w-0 items-center gap-2 rounded-md border bg-white px-3 text-left text-base text-slate-900 transition-[border-color,box-shadow] duration-150 outline-none',
          'border-slate-300 hover:border-slate-400 focus-visible:border-brand-500 focus-visible:ring-3 focus-visible:ring-brand-500/15',
          'aria-invalid:border-rose-500 disabled:cursor-not-allowed disabled:opacity-60',
          'dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600',
          // default height unless the caller sets one (conflicting h-* classes resolve by CSS order, not by position)
          !/(^|s)h-d/.test(className ?? '') && 'h-10',
          open && 'border-brand-500 ring-3 ring-brand-500/15',
          className,
        )}
      >
        <span className={cx('min-w-0 flex-1 truncate', !selected?.value && 'text-slate-500')}>{selected?.label ?? ''}</span>
        <ChevronDown className={cx('size-4 shrink-0 text-slate-400 transition-transform duration-200', open && 'rotate-180')} aria-hidden />
      </button>

      {open &&
        pos &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={ariaLabel}
            aria-activedescendant={`${listId}-${active}`}
            onKeyDown={onListKey}
            style={{
              outline: 'none', // the global :focus-visible ring is unlayered and would beat outline-none
              position: 'fixed',
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }),
            }}
            className={cx(
              'thin-scrollbar z-[70] overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white p-1 shadow-xl outline-none dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/60',
              pos.up ? 'origin-bottom animate-dropdown-up' : 'origin-top animate-dropdown',
            )}
          >
            {options.map((o, i) => {
              const isSelected = o.value === current
              return (
                <li
                  key={o.value + i}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={o.disabled}
                  onMouseEnter={() => !o.disabled && setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(i)}
                  className={cx(
                    'flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-[0.95rem] transition-colors duration-75 select-none',
                    o.disabled && 'cursor-not-allowed opacity-40',
                    i === active && !o.disabled && 'bg-slate-100 dark:bg-slate-800',
                    isSelected ? 'font-semibold text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-200',
                  )}
                >
                  <span className="num min-w-0 flex-1 truncate">{o.label}</span>
                  <Check className={cx('size-4 shrink-0', isSelected ? 'text-brand-600 dark:text-brand-300' : 'invisible')} aria-hidden />
                </li>
              )
            })}
          </ul>,
          document.body,
        )}
    </>
  )
}
