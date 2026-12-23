import { Suspense, type ReactNode } from 'react'
import { RouteFallback } from '@/components/ui'

export interface LazyRouteProps {
  children: ReactNode
}

export function LazyRoute({ children }: LazyRouteProps) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>
}
