import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Lang } from '../i18n'
import { ClockIcon } from '../icons'
import { format12HourTime } from '../notifications/branchHours'

type Period = 'AM' | 'PM'

type Parsed12 = {
  hour12: number
  minute: number
  period: Period
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MINUTES_60 = Array.from({ length: 60 }, (_, idx) => idx)
const POPOVER_EST_HEIGHT = 276
const POPOVER_WIDTH = 236

function parse24Hour(value: string | null | undefined): Parsed12 {
  const match = /^(\d{1,2}):(\d{2})/.exec((value ?? '').trim())
  if (!match) return { hour12: 9, minute: 0, period: 'AM' }
  const h24 = Number(match[1])
  const min = Number(match[2])
  if (!Number.isFinite(h24) || !Number.isFinite(min) || h24 < 0 || h24 > 23 || min < 0 || min > 59) {
    return { hour12: 9, minute: 0, period: 'AM' }
  }
  const period: Period = h24 >= 12 ? 'PM' : 'AM'
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12
  return { hour12, minute: min, period }
}

function to24Hour(hour12: number, minute: number, period: Period): string {
  let h24 = hour12 % 12
  if (period === 'PM') h24 += 12
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

type Props = {
  value: string | null | undefined
  onChange: (next24h: string) => void
  ariaLabel: string
  lang: Lang
  className?: string
  disabled?: boolean
}

export function TimeWheelPicker({ value, onChange, ariaLabel, lang, className = '', disabled = false }: Props) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const parsed = useMemo(() => parse24Hour(value), [value])
  const display = format12HourTime(value, lang)

  const updatePosition = () => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const placeAbove = spaceBelow < POPOVER_EST_HEIGHT && rect.top > POPOVER_EST_HEIGHT
    const rawLeft = lang === 'ar' ? rect.right - POPOVER_WIDTH : rect.left
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - POPOVER_WIDTH - 12))
    const top = placeAbove ? Math.max(12, rect.top - POPOVER_EST_HEIGHT - 6) : Math.min(window.innerHeight - POPOVER_EST_HEIGHT - 12, rect.bottom + 6)
    setCoords({ top, left, placeAbove })
  }

  useEffect(() => {
    if (!open) return undefined
    updatePosition()

    const scrollSelected = () => {
      const container = popoverRef.current
      if (!container) return
      const selected = container.querySelectorAll<HTMLElement>('[aria-selected="true"]')
      for (const item of selected) {
        item.scrollIntoView?.({ block: 'center' })
      }
    }
    const rafId = window.requestAnimationFrame(scrollSelected)

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    const onResizeOrScroll = () => updatePosition()

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onResizeOrScroll)
    window.addEventListener('scroll', onResizeOrScroll, true)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onResizeOrScroll)
      window.removeEventListener('scroll', onResizeOrScroll, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lang])

  const selectPart = (next: Partial<Parsed12>) => {
    const merged: Parsed12 = { ...parsed, ...next }
    onChange(to24Hour(merged.hour12, merged.minute, merged.period))
  }

  const labels = lang === 'ar'
    ? { hour: 'الساعة', minute: 'الدقيقة', period: 'الفترة', am: 'ص', pm: 'م', done: 'تم' }
    : { hour: 'Hour', minute: 'Minute', period: 'Period', am: 'AM', pm: 'PM', done: 'Done' }

  const wheelColumnClass =
    'flex h-44 w-full snap-y snap-mandatory flex-col gap-1 overflow-y-auto overscroll-contain px-1 py-1.5 [scrollbar-width:thin]'
  const optionClass = (active: boolean) =>
    `snap-center rounded-lg px-2 py-1.5 text-center text-xs font-bold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 ${
      active
        ? 'bg-brand-600 text-white shadow-sm'
        : 'text-ink-700 hover:bg-brand-50 hover:text-brand-700'
    }`

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((current) => !current)
        }}
        className={`flex items-center justify-between gap-2 text-start select-none ${
          open ? 'border-brand-400 bg-white ring-2 ring-brand-200' : ''
        } ${className}`}
      >
        <bdi dir="ltr" className="truncate font-semibold tabular-nums text-ink-900">
          {display}
        </bdi>
        <ClockIcon className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={ariaLabel}
            dir="ltr"
            style={{ top: coords.top, left: coords.left, width: POPOVER_WIDTH }}
            className={`fixed z-[80] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_20px_50px_-12px_rgba(48,43,40,0.35)] ring-1 ring-ink-900/5 ${
              coords.placeAbove ? 'origin-bottom' : 'origin-top'
            }`}
          >
            <div className="flex items-center justify-between border-b border-line/80 bg-cream-50/90 px-3 py-2">
              <span className="text-xs font-extrabold tabular-nums text-brand-700">
                {display}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
                className="rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
              >
                {labels.done}
              </button>
            </div>

            <div className="grid grid-cols-3 divide-x divide-line/70 p-1.5">
              <div role="listbox" aria-label={labels.hour} className={wheelColumnClass}>
                {HOURS_12.map((h) => {
                  const active = parsed.hour12 === h
                  return (
                    <button
                      key={h}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => selectPart({ hour12: h })}
                      className={optionClass(active)}
                    >
                      {String(h).padStart(2, '0')}
                    </button>
                  )
                })}
              </div>

              <div role="listbox" aria-label={labels.minute} className={wheelColumnClass}>
                {MINUTES_60.map((m) => {
                  const active = parsed.minute === m
                  return (
                    <button
                      key={m}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => selectPart({ minute: m })}
                      className={optionClass(active)}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  )
                })}
              </div>

              <div role="listbox" aria-label={labels.period} className="flex h-44 w-full flex-col justify-start gap-1.5 px-1.5 py-1.5">
                {(['AM', 'PM'] as const).map((p) => {
                  const active = parsed.period === p
                  return (
                    <button
                      key={p}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => selectPart({ period: p })}
                      className={optionClass(active)}
                    >
                      {p === 'AM' ? labels.am : labels.pm}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
