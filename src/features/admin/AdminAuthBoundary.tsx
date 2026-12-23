import { Outlet } from 'react-router-dom'
import { AuthProvider } from '@/app/providers/AuthProvider'

export function AdminAuthBoundary() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  )
}
