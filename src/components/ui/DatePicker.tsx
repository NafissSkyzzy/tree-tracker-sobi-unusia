import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { getJakartaTodayIso } from '@/utils/date'

export interface DatePickerProps {
  id?: string | undefined
  name?: string | undefined
  value: string
  onChange: (value: string) => void
  min?: string | undefined
  max?: string | undefined
  placeholder?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  hasError?: boolean | undefined
  clearable?: boolean | undefined
  variant?: 'default' | 'canopy' | undefined
  className?: string | undefined
  'aria-describedby'?: string | undefined
  'aria-required'?: boolean | 'true' | 'false' | undefined
  'aria-label'?: string | undefined
}

interface ParsedIsoDate {
  year: number
  month: number // 0..11
  day: number // 1..31
}

interface PopoverPosition {
  top: number
  left: number
  openUpward: boolean
  maxHeight: number
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const

const WEEKDAY_SHORT_NAMES = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const CLOSE_ANIMATION_MS = 140
const VIEWPORT_PADDING = 12
const POPOVER_GAP = 6
const ESTIMATED_CALENDAR_HEIGHT = 368

function parseIsoDate(iso: string | undefined): ParsedIsoDate | null {
  if (!iso) return null
  const match = ISO_DATE_PATTERN.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  const check = new Date(Date.UTC(year, monthIndex, day))
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== monthIndex ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return { year, month: monthIndex, day }
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const date = new Date(Date.UTC(year, monthIndex, day))
  const y = String(date.getUTCFullYear()).padStart(4, '0')
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatDisplayDate(iso: string): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return iso
  return `${parsed.day} ${MONTH_SHORT_NAMES[parsed.month]} ${parsed.year}`
}

function clampIso(iso: string, min?: string, max?: string): string {
  if (min && iso < min) return min
  if (max && iso > max) return max
  return iso
}

function isOutOfBounds(iso: string, min?: string, max?: string): boolean {
  if (min && iso < min) return true
  if (max && iso > max) return true
  return false
}

function buildCalendarCells(viewYear: number, viewMonth: number): {
  iso: string
  day: number
  inCurrentMonth: boolean
}[] {
  const firstDayUtc = new Date(Date.UTC(viewYear, viewMonth, 1))
  // Convert Sunday=0..Saturday=6 into Monday-first offset 0..6.
  const mondayOffset = (firstDayUtc.getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate()

  const cells: { iso: string; day: number; inCurrentMonth: boolean }[] = []

  // Leading days from previous month
  for (let i = mondayOffset - 1; i >= 0; i -= 1) {
    const prevDate = new Date(Date.UTC(viewYear, viewMonth, -i))
    cells.push({
      iso: toIsoDate(prevDate.getUTCFullYear(), prevDate.getUTCMonth(), prevDate.getUTCDate()),
      day: prevDate.getUTCDate(),
      inCurrentMonth: false,
    })
  }

  // Days in active month
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      iso: toIsoDate(viewYear, viewMonth, day),
      day,
      inCurrentMonth: true,
    })
  }

  // Trailing days to complete 6 balanced rows (42 cells) or clean multiple of 7
  const totalCells = cells.length <= 35 ? 35 : 42
  const trailingCount = totalCells - cells.length
  for (let day = 1; day <= trailingCount; day += 1) {
    const nextDate = new Date(Date.UTC(viewYear, viewMonth + 1, day))
    cells.push({
      iso: toIsoDate(nextDate.getUTCFullYear(), nextDate.getUTCMonth(), nextDate.getUTCDate()),
      day: nextDate.getUTCDate(),
      inCurrentMonth: false,
    })
  }

  return cells
}

function computePosition(triggerEl: HTMLElement): PopoverPosition {
  const rect = triggerEl.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const popoverWidth = Math.min(312, vw - VIEWPORT_PADDING * 2)
  const spaceBelow = vh - rect.bottom - VIEWPORT_PADDING - POPOVER_GAP
  const spaceAbove = rect.top - VIEWPORT_PADDING - POPOVER_GAP
  const openUpward = spaceBelow < ESTIMATED_CALENDAR_HEIGHT && spaceAbove > spaceBelow
  const availableSpace = openUpward ? spaceAbove : spaceBelow
  const maxHeight = Math.max(220, availableSpace)
  const left = Math.max(
    VIEWPORT_PADDING,
    Math.min(rect.left, vw - popoverWidth - VIEWPORT_PADDING),
  )
  const top = openUpward ? rect.top - POPOVER_GAP : rect.bottom + POPOVER_GAP
  return { top, left, openUpward, maxHeight }
}

function buildYearRange(viewYear: number, min?: string, max?: string): number[] {
  const minYear = parseIsoDate(min)?.year ?? Math.min(viewYear, 2024)
  const maxYear = parseIsoDate(max)?.year ?? Math.max(viewYear, 2030)
  const start = Math.min(minYear, viewYear)
  const end = Math.max(maxYear, viewYear)
  const years: number[] = []
  for (let y = start; y <= end; y += 1) {
    years.push(y)
  }
  if (years.length === 1) {
    return years
  }
  return years
}

export function DatePicker({
  id,
  name,
  value,
  onChange,
  min,
  max,
  placeholder = 'Pilih tanggal',
  disabled = false,
  required = false,
  hasError = false,
  clearable = false,
  variant = 'default',
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-required': ariaRequired,
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const generatedId = useId()
  const dialogId = `${id ?? generatedId}-calendar`
  const todayIso = useMemo(() => getJakartaTodayIso(), [])

  const [isRendered, setIsRendered] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [panelMode, setPanelMode] = useState<'days' | 'months' | 'years'>('days')
  const [viewYear, setViewYear] = useState(() => {
    const initial = parseIsoDate(value) ?? parseIsoDate(clampIso(todayIso, min, max))
    return initial?.year ?? new Date().getFullYear()
  })
  const [viewMonth, setViewMonth] = useState(() => {
    const initial = parseIsoDate(value) ?? parseIsoDate(clampIso(todayIso, min, max))
    return initial?.month ?? new Date().getMonth()
  })
  const [focusedIso, setFocusedIso] = useState<string>(() =>
    parseIsoDate(value) ? value : clampIso(todayIso, min, max),
  )

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const closeTimerRef = useRef<number | null>(null)

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const closeCalendar = useCallback(
    (restoreFocus = false) => {
      clearCloseTimer()
      setIsOpen(false)
      setPanelMode('days')
      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      if (reduceMotion) {
        setIsRendered(false)
      } else {
        closeTimerRef.current = window.setTimeout(() => {
          setIsRendered(false)
          closeTimerRef.current = null
        }, CLOSE_ANIMATION_MS)
      }
      if (restoreFocus) {
        triggerRef.current?.focus()
      }
    },
    [clearCloseTimer],
  )

  const openCalendar = useCallback(() => {
    if (disabled || !triggerRef.current) return
    clearCloseTimer()
    const targetIso = parseIsoDate(value) ? value : clampIso(todayIso, min, max)
    const target = parseIsoDate(targetIso)
    if (target) {
      setViewYear(target.year)
      setViewMonth(target.month)
      setFocusedIso(targetIso)
    }
    setPanelMode('days')
    setPosition(computePosition(triggerRef.current))
    setIsRendered(true)
    setIsOpen(true)
  }, [disabled, clearCloseTimer, value, todayIso, min, max])

  const selectDate = useCallback(
    (iso: string) => {
      if (isOutOfBounds(iso, min, max)) return
      onChange(iso)
      closeCalendar(true)
    },
    [min, max, onChange, closeCalendar],
  )

  const shiftMonth = useCallback(
    (delta: number) => {
      const shifted = new Date(Date.UTC(viewYear, viewMonth + delta, 1))
      setViewYear(shifted.getUTCFullYear())
      setViewMonth(shifted.getUTCMonth())
    },
    [viewYear, viewMonth],
  )

  useEffect(() => {
    if (!isRendered) return

    const updatePosition = () => {
      if (!triggerRef.current) return
      setPosition(computePosition(triggerRef.current))
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target)) return
      if (popoverRef.current?.contains(target)) return
      closeCalendar(false)
    }

    const handleGlobalKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeCalendar(true)
      }
    }

    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleGlobalKey)

    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleGlobalKey)
    }
  }, [isRendered, closeCalendar])

  useEffect(() => {
    return () => clearCloseTimer()
  }, [clearCloseTimer])

  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = parseIsoDate(focusedIso)
    if (!current) return

    let nextDate: Date | null = null
    if (event.key === 'ArrowLeft') {
      nextDate = new Date(Date.UTC(current.year, current.month, current.day - 1))
    } else if (event.key === 'ArrowRight') {
      nextDate = new Date(Date.UTC(current.year, current.month, current.day + 1))
    } else if (event.key === 'ArrowUp') {
      nextDate = new Date(Date.UTC(current.year, current.month, current.day - 7))
    } else if (event.key === 'ArrowDown') {
      nextDate = new Date(Date.UTC(current.year, current.month, current.day + 7))
    } else if (event.key === 'PageUp') {
      nextDate = new Date(Date.UTC(current.year, current.month - 1, current.day))
    } else if (event.key === 'PageDown') {
      nextDate = new Date(Date.UTC(current.year, current.month + 1, current.day))
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectDate(focusedIso)
      return
    }

    if (nextDate) {
      event.preventDefault()
      const nextIso = toIsoDate(
        nextDate.getUTCFullYear(),
        nextDate.getUTCMonth(),
        nextDate.getUTCDate(),
      )
      setFocusedIso(nextIso)
      setViewYear(nextDate.getUTCFullYear())
      setViewMonth(nextDate.getUTCMonth())
    }
  }

  const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth])
  const yearOptions = useMemo(() => buildYearRange(viewYear, min, max), [viewYear, min, max])

  const minMonthKey = useMemo(() => {
    const p = parseIsoDate(min)
    return p ? p.year * 12 + p.month : null
  }, [min])
  const maxMonthKey = useMemo(() => {
    const p = parseIsoDate(max)
    return p ? p.year * 12 + p.month : null
  }, [max])

  const currentMonthKey = viewYear * 12 + viewMonth
  const canGoPrevMonth = minMonthKey === null || currentMonthKey > minMonthKey
  const canGoNextMonth = maxMonthKey === null || currentMonthKey < maxMonthKey
  const isTodaySelectable = !isOutOfBounds(todayIso, min, max)
  const isCanopy = variant === 'canopy'
  const showClearButton = clearable && Boolean(value) && !disabled

  const triggerClasses = isCanopy
    ? cn(
        'flex w-full min-h-[46px] items-center justify-between gap-2 rounded-xl border-[1.5px] bg-[var(--kv-surface,#ffffff)] px-3.5 py-2.5 text-left text-base font-semibold leading-[1.4] transition-colors duration-150',
        'font-[Nunito,ui-sans-serif,system-ui,sans-serif] tabular-nums',
        'focus-visible:outline-2 focus-visible:outline-offset-2',
        showClearButton && 'pr-11',
        disabled
          ? 'border-[var(--kv-border,#c8ddaa)] bg-[var(--kv-canvas,#f4f7ee)] text-[var(--kv-ink-muted,#4b634e)] cursor-not-allowed'
          : hasError
            ? 'border-[var(--kv-error,#8c2d19)] bg-[#fff6f4] text-[var(--kv-ink,#123d1b)] focus-visible:outline-[var(--kv-error,#8c2d19)]'
            : isOpen
              ? 'border-[var(--kv-forest,#164f20)] bg-[var(--kv-surface,#ffffff)] text-[var(--kv-ink,#123d1b)] ring-2 ring-[#c9f347]/65 focus-visible:outline-[var(--kv-forest,#164f20)]'
              : 'border-[var(--kv-border-strong,#4b634e)] text-[var(--kv-ink,#123d1b)] hover:border-[var(--kv-forest,#164f20)] focus-visible:outline-[var(--kv-forest,#164f20)]',
        className,
      )
    : cn(
        'flex w-full min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-control)] border bg-surface px-3 py-2 text-left text-sm font-medium transition-colors duration-150',
        'tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2',
        showClearButton && 'pr-11',
        disabled
          ? 'border-border bg-surface-muted text-ink-muted cursor-not-allowed'
          : hasError
            ? 'border-status-error bg-status-error-bg/30 text-ink focus-visible:outline-status-error'
            : isOpen
              ? 'border-forest bg-surface text-ink ring-2 ring-[#c9f347]/60 focus-visible:outline-forest'
              : 'border-border-strong text-ink hover:border-forest focus-visible:outline-forest',
        className,
      )

  return (
    <div className="relative w-full">
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={dialogId}
        aria-invalid={hasError || undefined}
        aria-describedby={ariaDescribedBy}
        aria-required={ariaRequired ?? (required || undefined)}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (isOpen ? closeCalendar(false) : openCalendar())}
        className={triggerClasses}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Calendar
            aria-hidden="true"
            className={cn(
              'h-4 w-4 shrink-0',
              isCanopy ? 'text-[var(--kv-forest,#164f20)]' : 'text-ink-secondary',
            )}
            strokeWidth={isCanopy ? 2.25 : 1.9}
          />
          <span
            className={cn(
              'truncate',
              !value && !disabled
                ? isCanopy
                  ? 'text-[var(--kv-ink-muted,#4b634e)]'
                  : 'text-ink-muted'
                : '',
            )}
          >
            {value ? formatDisplayDate(value) : placeholder}
          </span>
        </span>
        {!showClearButton ? (
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'h-4 w-4 shrink-0 transition-transform duration-200',
              isCanopy ? 'text-[var(--kv-forest,#164f20)]' : 'text-ink-secondary',
              isOpen && 'rotate-180',
            )}
            strokeWidth={isCanopy ? 2.5 : 2}
          />
        ) : null}
      </button>

      {showClearButton ? (
        <button
          type="button"
          aria-label="Hapus tanggal"
          onClick={() => {
            onChange('')
            triggerRef.current?.focus()
          }}
          className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#4b634e] transition-colors hover:bg-[#e8f4e5] hover:text-[#123d1b] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#164f20]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2.25} />
        </button>
      ) : null}

      {isRendered && position && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              id={dialogId}
              role="dialog"
              aria-modal="false"
              aria-label="Pilih tanggal"
              style={{
                position: 'fixed',
                left: `${position.left}px`,
                width: 'min(312px, calc(100vw - 24px))',
                maxHeight: `${position.maxHeight}px`,
                zIndex: 80,
                ...(position.openUpward
                  ? { bottom: `${window.innerHeight - position.top}px` }
                  : { top: `${position.top}px` }),
              }}
              className={cn(
                'overflow-y-auto rounded-2xl border border-[#c8ddaa] bg-white p-3.5 font-[Nunito,ui-sans-serif,system-ui,sans-serif] text-[#123d1b] shadow-[0_16px_36px_-12px_rgba(18,61,27,0.24),0_4px_10px_-2px_rgba(18,61,27,0.08)]',
                isOpen
                  ? position.openUpward
                    ? 'tt-popover-enter-up'
                    : 'tt-popover-enter'
                  : 'tt-popover-exit',
              )}
            >
              {/* Month / Year navigation header */}
              <div className="mb-3 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  aria-label="Bulan sebelumnya"
                  disabled={!canGoPrevMonth}
                  onClick={() => {
                    setPanelMode('days')
                    shiftMonth(-1)
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#d5e7c8] bg-[#f4f7ee] text-[#123d1b] transition-colors hover:bg-[#e8f4e5] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
                </button>

                <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
                  <button
                    type="button"
                    aria-pressed={panelMode === 'months'}
                    onClick={() =>
                      setPanelMode((prev) => (prev === 'months' ? 'days' : 'months'))
                    }
                    className={cn(
                      'inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-sm font-extrabold transition-colors',
                      panelMode === 'months'
                        ? 'bg-[#eef8d2] text-[#123d1b]'
                        : 'text-[#123d1b] hover:bg-[#e8f4e5]',
                    )}
                  >
                    <span>{MONTH_NAMES[viewMonth]}</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 text-[#164f20] transition-transform duration-150',
                        panelMode === 'months' && 'rotate-180',
                      )}
                      aria-hidden="true"
                      strokeWidth={2.5}
                    />
                  </button>

                  {yearOptions.length > 1 ? (
                    <button
                      type="button"
                      aria-pressed={panelMode === 'years'}
                      onClick={() =>
                        setPanelMode((prev) => (prev === 'years' ? 'days' : 'years'))
                      }
                      className={cn(
                        'inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-sm font-extrabold tabular-nums transition-colors',
                        panelMode === 'years'
                          ? 'bg-[#eef8d2] text-[#123d1b]'
                          : 'text-[#123d1b] hover:bg-[#e8f4e5]',
                      )}
                    >
                      <span>{viewYear}</span>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 text-[#164f20] transition-transform duration-150',
                          panelMode === 'years' && 'rotate-180',
                        )}
                        aria-hidden="true"
                        strokeWidth={2.5}
                      />
                    </button>
                  ) : (
                    <span className="px-1.5 text-sm font-extrabold tabular-nums text-[#123d1b]">
                      {viewYear}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Bulan berikutnya"
                  disabled={!canGoNextMonth}
                  onClick={() => {
                    setPanelMode('days')
                    shiftMonth(1)
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#d5e7c8] bg-[#f4f7ee] text-[#123d1b] transition-colors hover:bg-[#e8f4e5] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" strokeWidth={2.25} />
                </button>
              </div>

              {panelMode === 'months' ? (
                <div className="grid grid-cols-3 gap-1.5 py-1">
                  {MONTH_SHORT_NAMES.map((label, monthIdx) => {
                    const monthKey = viewYear * 12 + monthIdx
                    const monthDisabled =
                      (minMonthKey !== null && monthKey < minMonthKey) ||
                      (maxMonthKey !== null && monthKey > maxMonthKey)
                    const isCurrent = monthIdx === viewMonth
                    return (
                      <button
                        key={label}
                        type="button"
                        disabled={monthDisabled}
                        onClick={() => {
                          setViewMonth(monthIdx)
                          setPanelMode('days')
                        }}
                        className={cn(
                          'min-h-[42px] rounded-xl text-sm font-bold transition-colors',
                          monthDisabled
                            ? 'cursor-not-allowed text-[#9aa89c]'
                            : isCurrent
                              ? 'bg-[#164f20] text-[#fffdeb]'
                              : 'text-[#123d1b] hover:bg-[#eef8d2]',
                        )}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              ) : panelMode === 'years' ? (
                <div className="grid max-h-[216px] grid-cols-3 gap-1.5 overflow-y-auto py-1">
                  {yearOptions.map((year) => {
                    const isCurrent = year === viewYear
                    return (
                      <button
                        key={year}
                        type="button"
                        onClick={() => {
                          setViewYear(year)
                          if (minMonthKey !== null && year * 12 + viewMonth < minMonthKey) {
                            const p = parseIsoDate(min)
                            if (p) setViewMonth(p.month)
                          } else if (maxMonthKey !== null && year * 12 + viewMonth > maxMonthKey) {
                            const p = parseIsoDate(max)
                            if (p) setViewMonth(p.month)
                          }
                          setPanelMode('days')
                        }}
                        className={cn(
                          'min-h-[42px] rounded-xl text-sm font-bold tabular-nums transition-colors',
                          isCurrent
                            ? 'bg-[#164f20] text-[#fffdeb]'
                            : 'text-[#123d1b] hover:bg-[#eef8d2]',
                        )}
                      >
                        {year}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div onKeyDown={handleGridKeyDown}>
                  <div className="mb-1 grid grid-cols-7 gap-1 text-center">
                    {WEEKDAY_SHORT_NAMES.map((dayName) => (
                      <span
                        key={dayName}
                        className="py-1 text-[0.6875rem] font-extrabold text-[#4b634e]"
                      >
                        {dayName}
                      </span>
                    ))}
                  </div>
                  <div role="grid" aria-label={`${MONTH_NAMES[viewMonth]} ${viewYear}`} className="grid grid-cols-7 gap-1">
                    {cells.map((cell) => {
                      const isSelected = value === cell.iso
                      const isToday = todayIso === cell.iso
                      const cellDisabled = isOutOfBounds(cell.iso, min, max)
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          disabled={cellDisabled}
                          aria-pressed={isSelected}
                          aria-current={isToday ? 'date' : undefined}
                          aria-label={formatDisplayDate(cell.iso)}
                          onFocus={() => setFocusedIso(cell.iso)}
                          onClick={() => selectDate(cell.iso)}
                          className={cn(
                            'inline-flex min-h-[38px] items-center justify-center rounded-xl text-sm tabular-nums transition-colors',
                            cellDisabled
                              ? 'cursor-not-allowed text-[#a2b0a4]/70'
                              : isSelected
                                ? 'bg-[#164f20] font-extrabold text-[#fffdeb] shadow-[0_2px_0_#0b2a1c]'
                                : isToday
                                  ? 'bg-[#eef8d2]/60 font-extrabold text-[#123d1b] ring-1 ring-[#164f20]/60 hover:bg-[#eef8d2]'
                                  : cell.inCurrentMonth
                                    ? 'font-semibold text-[#123d1b] hover:bg-[#eef8d2]'
                                    : 'font-medium text-[#6e8271] hover:bg-[#e8f4e5] hover:text-[#123d1b]',
                          )}
                        >
                          {cell.day}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#d5e7c8] pt-2.5">
                <button
                  type="button"
                  disabled={!isTodaySelectable}
                  onClick={() => selectDate(todayIso)}
                  className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-extrabold text-[#164f20] transition-colors hover:bg-[#eef8d2] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Hari ini
                </button>
                <div className="flex items-center gap-1">
                  {clearable && value ? (
                    <button
                      type="button"
                      onClick={() => {
                        onChange('')
                        closeCalendar(true)
                      }}
                      className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-bold text-[#8c2d19] transition-colors hover:bg-[#fbece8]"
                    >
                      Hapus
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => closeCalendar(true)}
                    className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-bold text-[#4b634e] transition-colors hover:bg-[#edf2e4] hover:text-[#123d1b]"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
