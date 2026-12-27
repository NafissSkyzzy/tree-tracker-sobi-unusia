import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean | undefined
}

export interface SelectProps {
  id?: string | undefined
  name?: string | undefined
  value?: string | number | readonly string[] | undefined
  defaultValue?: string | number | readonly string[] | undefined
  options?: readonly SelectOption[] | undefined
  placeholder?: string | undefined
  hasError?: boolean | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  variant?: 'default' | 'canopy' | undefined
  className?: string | undefined
  'aria-invalid'?: boolean | 'true' | 'false' | undefined
  'aria-describedby'?: string | undefined
  'aria-required'?: boolean | 'true' | 'false' | undefined
  'aria-label'?: string | undefined
  onChange?: ((event: ChangeEvent<HTMLSelectElement>) => void) | undefined
  onValueChange?: ((value: string) => void) | undefined
  children?: ReactNode | undefined
}

interface PopoverPosition {
  top: number
  left: number
  width: number
  openUpward: boolean
  maxHeight: number
}

const CLOSE_ANIMATION_MS = 140
const VIEWPORT_PADDING = 12
const POPOVER_GAP = 6
const PREFERRED_MENU_HEIGHT = 272

function extractTextContent(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractTextContent).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractTextContent(node.props.children)
  }
  return ''
}

function parseOptionChildren(children: ReactNode): SelectOption[] {
  const result: SelectOption[] = []

  const visit = (nodes: ReactNode) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) return

      if (child.type === Fragment) {
        const fragProps = child.props as { children?: ReactNode }
        visit(fragProps.children)
        return
      }

      if (child.type === 'option') {
        const optProps = child.props as {
          value?: string | number | readonly string[]
          disabled?: boolean
          children?: ReactNode
        }
        const label = extractTextContent(optProps.children)
        const rawValue = optProps.value
        const value =
          rawValue === undefined
            ? label
            : Array.isArray(rawValue)
              ? String(rawValue[0] ?? '')
              : String(rawValue)
        result.push({
          value,
          label,
          disabled: Boolean(optProps.disabled),
        })
      }
    })
  }

  visit(children)
  return result
}

function normalizeValue(raw: string | number | readonly string[] | undefined): string | undefined {
  if (raw === undefined) return undefined
  if (Array.isArray(raw)) return String(raw[0] ?? '')
  return String(raw)
}

function computePosition(triggerEl: HTMLElement): PopoverPosition {
  const rect = triggerEl.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const spaceBelow = vh - rect.bottom - VIEWPORT_PADDING - POPOVER_GAP
  const spaceAbove = rect.top - VIEWPORT_PADDING - POPOVER_GAP
  const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow
  const availableSpace = openUpward ? spaceAbove : spaceBelow
  const maxHeight = Math.max(140, Math.min(PREFERRED_MENU_HEIGHT, availableSpace))

  const width = Math.min(Math.max(rect.width, 180), vw - VIEWPORT_PADDING * 2)
  const left = Math.max(
    VIEWPORT_PADDING,
    Math.min(rect.left, vw - width - VIEWPORT_PADDING),
  )
  const top = openUpward ? rect.top - POPOVER_GAP : rect.bottom + POPOVER_GAP

  return { top, left, width, openUpward, maxHeight }
}

export function Select({
  id,
  name,
  value,
  defaultValue,
  options,
  placeholder,
  hasError = false,
  disabled = false,
  required = false,
  variant = 'default',
  className,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  'aria-required': ariaRequired,
  'aria-label': ariaLabel,
  onChange,
  onValueChange,
  children,
}: SelectProps) {
  const generatedId = useId()
  const listboxId = `${id ?? generatedId}-listbox`

  const parsedOptions = useMemo(
    () => (options ? [...options] : parseOptionChildren(children)),
    [options, children],
  )

  const isControlled = value !== undefined
  const [internalValue, setInternalValue] = useState<string>(
    () => normalizeValue(defaultValue) ?? parsedOptions[0]?.value ?? '',
  )
  const currentValue = isControlled ? (normalizeValue(value) ?? '') : internalValue

  const [isRendered, setIsRendered] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [activeIndex, setActiveIndex] = useState(-1)

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const closeTimerRef = useRef<number | null>(null)
  const typeaheadRef = useRef<{ buffer: string; timer: number | null }>({
    buffer: '',
    timer: null,
  })

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      clearCloseTimer()
      setIsOpen(false)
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

  const findInitialActiveIndex = useCallback(
    (direction: 'current' | 'first' | 'last' = 'current'): number => {
      if (direction === 'first') {
        return parsedOptions.findIndex((opt) => !opt.disabled)
      }
      if (direction === 'last') {
        for (let i = parsedOptions.length - 1; i >= 0; i -= 1) {
          if (!parsedOptions[i]?.disabled) return i
        }
        return -1
      }
      const selectedIdx = parsedOptions.findIndex(
        (opt) => opt.value === currentValue && !opt.disabled,
      )
      if (selectedIdx >= 0) return selectedIdx
      return parsedOptions.findIndex((opt) => !opt.disabled)
    },
    [parsedOptions, currentValue],
  )

  const openMenu = useCallback(
    (initialDirection: 'current' | 'first' | 'last' = 'current') => {
      if (disabled || !triggerRef.current) return
      clearCloseTimer()
      setPosition(computePosition(triggerRef.current))
      setActiveIndex(findInitialActiveIndex(initialDirection))
      setIsRendered(true)
      setIsOpen(true)
    },
    [disabled, clearCloseTimer, findInitialActiveIndex],
  )

  const selectOption = useCallback(
    (option: SelectOption) => {
      if (option.disabled) return
      if (!isControlled) {
        setInternalValue(option.value)
      }
      onValueChange?.(option.value)
      if (onChange) {
        const syntheticEvent = {
          target: {
            value: option.value,
            name: name ?? '',
            id: id ?? '',
          },
          currentTarget: {
            value: option.value,
            name: name ?? '',
            id: id ?? '',
          },
        } as ChangeEvent<HTMLSelectElement>
        onChange(syntheticEvent)
      }
      closeMenu(true)
    },
    [isControlled, onValueChange, onChange, name, id, closeMenu],
  )

  // Reposition on scroll/resize and dismiss on outside pointerdown while open.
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
      closeMenu(false)
    }

    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    document.addEventListener('pointerdown', handlePointerDown)

    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [isRendered, closeMenu])

  useEffect(() => {
    const typeahead = typeaheadRef.current
    return () => {
      clearCloseTimer()
      if (typeahead.timer !== null) {
        window.clearTimeout(typeahead.timer)
      }
    }
  }, [clearCloseTimer])

  // Keep active keyboard option scrolled into view inside the listbox.
  useEffect(() => {
    if (!isOpen || activeIndex < 0) return
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' })
  }, [isOpen, activeIndex])

  const moveActive = (delta: number) => {
    if (parsedOptions.length === 0) return
    let idx = activeIndex
    for (let step = 0; step < parsedOptions.length; step += 1) {
      idx = (idx + delta + parsedOptions.length) % parsedOptions.length
      if (!parsedOptions[idx]?.disabled) {
        setActiveIndex(idx)
        return
      }
    }
  }

  const handleTypeahead = (key: string) => {
    const state = typeaheadRef.current
    if (state.timer !== null) window.clearTimeout(state.timer)
    state.buffer += key.toLowerCase()
    state.timer = window.setTimeout(() => {
      state.buffer = ''
      state.timer = null
    }, 600)

    const foundIdx = parsedOptions.findIndex(
      (opt) => !opt.disabled && opt.label.toLowerCase().startsWith(state.buffer),
    )
    if (foundIdx >= 0) {
      setActiveIndex(foundIdx)
      if (!isOpen) openMenu('current')
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return

    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        openMenu(event.key === 'ArrowDown' ? 'current' : 'current')
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        openMenu('last')
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        handleTypeahead(event.key)
      }
      return
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        moveActive(1)
        break
      case 'ArrowUp':
        event.preventDefault()
        moveActive(-1)
        break
      case 'Home': {
        event.preventDefault()
        const firstIdx = parsedOptions.findIndex((opt) => !opt.disabled)
        if (firstIdx >= 0) setActiveIndex(firstIdx)
        break
      }
      case 'End': {
        event.preventDefault()
        for (let i = parsedOptions.length - 1; i >= 0; i -= 1) {
          if (!parsedOptions[i]?.disabled) {
            setActiveIndex(i)
            break
          }
        }
        break
      }
      case 'Enter':
      case ' ': {
        event.preventDefault()
        const chosen = parsedOptions[activeIndex]
        if (chosen && !chosen.disabled) selectOption(chosen)
        break
      }
      case 'Escape':
        event.preventDefault()
        closeMenu(true)
        break
      case 'Tab':
        closeMenu(false)
        break
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          handleTypeahead(event.key)
        }
        break
    }
  }

  const selectedOption = parsedOptions.find((opt) => opt.value === currentValue)
  const displayLabel = selectedOption?.label ?? placeholder ?? parsedOptions[0]?.label ?? ''
  const isPlaceholder =
    currentValue === '' &&
    (selectedOption?.value === '' || !selectedOption) &&
    Boolean(selectedOption?.label || placeholder)
  const invalidState = Boolean(hasError || ariaInvalid === true || ariaInvalid === 'true')
  const isCanopy = variant === 'canopy'
  const activeOptionId =
    isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined

  const triggerClasses = isCanopy
    ? cn(
        'flex w-full min-h-[46px] items-center justify-between gap-2 rounded-xl border-[1.5px] bg-[var(--kv-surface,#ffffff)] px-3.5 py-2.5 text-left text-base font-semibold leading-[1.4] transition-colors duration-150',
        'font-[Nunito,ui-sans-serif,system-ui,sans-serif]',
        'focus-visible:outline-2 focus-visible:outline-offset-2',
        disabled
          ? 'border-[var(--kv-border,#c8ddaa)] bg-[var(--kv-canvas,#f4f7ee)] text-[var(--kv-ink-muted,#4b634e)] cursor-not-allowed'
          : invalidState
            ? 'border-[var(--kv-error,#8c2d19)] bg-[#fff6f4] text-[var(--kv-ink,#123d1b)] focus-visible:outline-[var(--kv-error,#8c2d19)]'
            : isOpen
              ? 'border-[var(--kv-forest,#164f20)] bg-[var(--kv-surface,#ffffff)] text-[var(--kv-ink,#123d1b)] ring-2 ring-[#c9f347]/65 focus-visible:outline-[var(--kv-forest,#164f20)]'
              : 'border-[var(--kv-border-strong,#4b634e)] text-[var(--kv-ink,#123d1b)] hover:border-[var(--kv-forest,#164f20)] focus-visible:outline-[var(--kv-forest,#164f20)]',
        className,
      )
    : cn(
        'flex w-full min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-control)] border bg-surface px-3 py-2 text-left text-sm font-medium transition-colors duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2',
        disabled
          ? 'border-border bg-surface-muted text-ink-muted cursor-not-allowed'
          : invalidState
            ? 'border-status-error bg-status-error-bg/30 text-ink focus-visible:outline-status-error'
            : isOpen
              ? 'border-forest bg-surface text-ink ring-2 ring-[#c9f347]/60 focus-visible:outline-forest'
              : 'border-border-strong text-ink hover:border-forest focus-visible:outline-forest',
        className,
      )

  return (
    <div className="relative w-full">
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-invalid={invalidState || undefined}
        aria-describedby={ariaDescribedBy}
        aria-required={ariaRequired ?? (required || undefined)}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (isOpen ? closeMenu(false) : openMenu('current'))}
        onKeyDown={handleKeyDown}
        className={triggerClasses}
      >
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            isPlaceholder && !disabled
              ? isCanopy
                ? 'text-[var(--kv-ink-muted,#4b634e)]'
                : 'text-ink-muted'
              : '',
          )}
        >
          {displayLabel}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'h-4 w-4 shrink-0 transition-transform duration-200',
            isCanopy ? 'text-[var(--kv-forest,#164f20)]' : 'text-ink-secondary',
            isOpen && 'rotate-180',
          )}
          strokeWidth={isCanopy ? 2.5 : 2}
        />
      </button>

      {isRendered && position && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              style={{
                position: 'fixed',
                left: `${position.left}px`,
                width: `${position.width}px`,
                zIndex: 80,
                ...(position.openUpward
                  ? { bottom: `${window.innerHeight - position.top}px` }
                  : { top: `${position.top}px` }),
              }}
              className={cn(
                'overflow-hidden rounded-xl border border-[#c8ddaa] bg-white shadow-[0_14px_32px_-10px_rgba(18,61,27,0.22),0_4px_10px_-2px_rgba(18,61,27,0.08)]',
                isOpen
                  ? position.openUpward
                    ? 'tt-popover-enter-up'
                    : 'tt-popover-enter'
                  : 'tt-popover-exit',
              )}
            >
              <div
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                style={{ maxHeight: `${position.maxHeight}px` }}
                className="overflow-y-auto p-1.5"
              >
                {parsedOptions.map((option, index) => {
                  const isSelected = option.value === currentValue
                  const isActive = index === activeIndex
                  return (
                    <button
                      key={`${option.value}-${index}`}
                      id={`${listboxId}-opt-${index}`}
                      ref={(el) => {
                        optionRefs.current[index] = el
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      disabled={option.disabled}
                      onMouseEnter={() => {
                        if (!option.disabled) setActiveIndex(index)
                      }}
                      onClick={() => selectOption(option)}
                      className={cn(
                        'flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors duration-100',
                        'font-[Nunito,ui-sans-serif,system-ui,sans-serif]',
                        option.disabled
                          ? 'cursor-not-allowed text-[#78887b]'
                          : isSelected
                            ? 'bg-[#eef8d2] font-bold text-[#123d1b]'
                            : isActive
                              ? 'bg-[#e8f4e5] font-semibold text-[#123d1b]'
                              : 'font-semibold text-[#37523b] hover:bg-[#e8f4e5] hover:text-[#123d1b]',
                      )}
                    >
                      <span className="min-w-0 flex-1 break-words leading-snug">
                        {option.label}
                      </span>
                      {isSelected ? (
                        <Check
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-[#164f20]"
                          strokeWidth={2.5}
                        />
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
