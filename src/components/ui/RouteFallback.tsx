import { LoadingState } from './LoadingState'

export function RouteFallback() {
  return (
    <div className="py-6">
      <LoadingState label="Memuat halaman..." />
    </div>
  )
}
