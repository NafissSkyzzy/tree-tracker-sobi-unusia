import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { LoadingState } from './LoadingState'

export interface TableColumn<T> {
  key: string
  header: string
  mobileLabel?: string | undefined
  align?: 'left' | 'right' | undefined
  cell: (row: T) => ReactNode
}

export interface DataTableProps<T> {
  caption: string
  columns: readonly TableColumn<T>[]
  rows: readonly T[]
  getRowKey: (row: T) => string
  isLoading?: boolean | undefined
  loadingLabel?: string | undefined
  errorMessage?: string | null | undefined
  errorAction?: ReactNode | undefined
  emptyTitle: string
  emptyDescription: string
  emptyAction?: ReactNode | undefined
  className?: string | undefined
}

export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowKey,
  isLoading = false,
  loadingLabel = 'Memuat data...',
  errorMessage = null,
  errorAction,
  emptyTitle,
  emptyDescription,
  emptyAction,
  className,
}: DataTableProps<T>) {
  if (isLoading) {
    return <LoadingState label={loadingLabel} className={className} />
  }

  if (errorMessage) {
    return (
      <ErrorState
        title="Gagal memuat data"
        message={errorMessage}
        action={errorAction}
        className={className}
      />
    )
  }

  if (rows.length === 0) {
    return (
      <div className={cn('rounded-[var(--radius-surface)] border border-border bg-surface', className)}>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b border-border bg-surface-muted/70">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={cn(
                      'px-4 py-3 text-xs font-semibold text-ink-secondary',
                      column.align === 'right' && 'text-right',
                    )}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
          </table>
        </div>
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
          className="rounded-none border-0"
        />
      </div>
    )
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[var(--radius-surface)] border border-border bg-surface',
        className,
      )}
    >
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-border bg-surface-muted/70">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    'px-4 py-3 text-xs font-semibold text-ink-secondary',
                    column.align === 'right' && 'text-right',
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={getRowKey(row)} className="hover:bg-canvas/70">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      'px-4 py-3 text-sm text-ink',
                      column.align === 'right' && 'text-right tabular-nums',
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-border md:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={getRowKey(row)} className="space-y-2 p-4">
            {columns.map((column) => (
              <div
                key={column.key}
                className="flex items-start justify-between gap-4 text-sm"
              >
                <span className="shrink-0 text-xs font-medium text-ink-muted">
                  {column.mobileLabel ?? column.header}
                </span>
                <span className="min-w-0 text-right text-ink">{column.cell(row)}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
