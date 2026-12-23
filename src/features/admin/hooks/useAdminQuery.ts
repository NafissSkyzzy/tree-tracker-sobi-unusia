import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { AdminLoadStatus } from '../constants/statusMeta'

export interface UseAdminQueryResult<T> {
  status: AdminLoadStatus
  data: T
  errorMessage: string | null
  refresh: () => void
  setData: Dispatch<SetStateAction<T>>
}

// Preserves the existing requestIdRef + async helper pattern so ESLint react-hooks/set-state-in-effect stays clean.
export function useAdminQuery<T>(
  fetcher: () => Promise<T>,
  initialData: T,
  fallbackErrorMessage: string,
): UseAdminQueryResult<T> {
  const [status, setStatus] = useState<AdminLoadStatus>('loading')
  const [data, setData] = useState<T>(initialData)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const requestIdRef = useRef(0)
  const fetcherRef = useRef(fetcher)
  const initialDataRef = useRef(initialData)
  const fallbackErrorRef = useRef(fallbackErrorMessage)

  useEffect(() => {
    fetcherRef.current = fetcher
    fallbackErrorRef.current = fallbackErrorMessage
  }, [fetcher, fallbackErrorMessage])

  const execute = useCallback(async (requestId: number) => {
    try {
      const result = await fetcherRef.current()
      if (requestIdRef.current !== requestId) return

      setData(result)
      setErrorMessage(null)
      setStatus('synced')
    } catch (error) {
      if (requestIdRef.current !== requestId) return

      setData(initialDataRef.current)
      setErrorMessage(error instanceof Error ? error.message : fallbackErrorRef.current)
      setStatus('error')
    }
  }, [])

  const refresh = useCallback(() => {
    const requestId = ++requestIdRef.current
    setStatus('loading')
    setErrorMessage(null)
    void execute(requestId)
  }, [execute])

  useEffect(() => {
    const requestId = ++requestIdRef.current
    void execute(requestId)
    return () => {
      requestIdRef.current += 1
    }
  }, [execute])

  return { status, data, errorMessage, refresh, setData }
}
