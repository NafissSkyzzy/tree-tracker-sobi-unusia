import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'

export interface TabItem<T extends string = string> {
  value: T
  label: string
}

export interface TabsProps<T extends string = string> {
  ariaLabel: string
  items: readonly TabItem<T>[]
  value: T
  onChange: (value: T) => void
  className?: string | undefined
}

export function Tabs<T extends string = string>({
  ariaLabel,
  items,
  value,
  onChange,
  className,
}: TabsProps<T>) {
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([])

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (items.length === 0) return

    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = items.length - 1

    if (nextIndex === null) return

    const nextItem = items[nextIndex]
    if (!nextItem) return

    event.preventDefault()
    onChange(nextItem.value)
    buttonsRef.current[nextIndex]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex flex-wrap gap-1 border-b border-border overflow-x-auto',
        className,
      )}
    >
      {items.map((item, index) => {
        const isSelected = item.value === value
        return (
          <button
            key={item.value}
            ref={(el) => {
              buttonsRef.current[index] = el
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              'relative min-h-[44px] shrink-0 px-3.5 py-2 text-sm font-medium transition-colors duration-150',
              isSelected
                ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-forest'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
