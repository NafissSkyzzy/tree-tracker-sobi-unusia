import { Outlet } from 'react-router-dom'
import { AppShell } from '@/components/layout'

export function RootLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}
