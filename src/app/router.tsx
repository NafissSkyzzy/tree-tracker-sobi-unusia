import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AdminShell, ParticipantShell } from '@/components/layout'
import { AdminAuthBoundary } from '@/features/admin/AdminAuthBoundary'
import { RequireAdmin } from '@/features/auth'
import {
  AdminAnalyticsPage,
  AdminLoginPage,
  AdminMapPage,
  AdminOverviewPage,
  AdminParticipantsPage,
  AdminReviewPage,
  AdminSystemPage,
  DesignSystemPage,
  NotFoundPage,
  ParticipantMapPage,
  ParticipantNewTreePage,
  ParticipantRecordsPage,
  WorkspaceHubPage,
} from './lazyPages'
import { LazyRoute } from './LazyRoute'
import { RootLayout } from './RootLayout'

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        path: '/',
        element: (
          <LazyRoute>
            <WorkspaceHubPage />
          </LazyRoute>
        ),
      },
      {
        path: '/design-system',
        element: (
          <LazyRoute>
            <DesignSystemPage />
          </LazyRoute>
        ),
      },
      {
        path: '*',
        element: (
          <LazyRoute>
            <NotFoundPage />
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/map',
    element: <ParticipantShell />,
    children: [
      {
        index: true,
        element: (
          <LazyRoute>
            <ParticipantMapPage />
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/participant',
    element: <ParticipantShell />,
    children: [
      {
        index: true,
        element: <Navigate to="/participant/new" replace />,
      },
      {
        path: 'new',
        element: (
          <LazyRoute>
            <ParticipantNewTreePage />
          </LazyRoute>
        ),
      },
      {
        path: 'records',
        element: (
          <LazyRoute>
            <ParticipantRecordsPage />
          </LazyRoute>
        ),
      },
      {
        path: 'map',
        element: (
          <LazyRoute>
            <ParticipantMapPage />
          </LazyRoute>
        ),
      },
    ],
  },
  {
    path: '/admin',
    element: <AdminAuthBoundary />,
    children: [
      {
        path: 'login',
        element: (
          <LazyRoute>
            <AdminLoginPage />
          </LazyRoute>
        ),
      },
      {
        element: (
          <RequireAdmin>
            <AdminShell />
          </RequireAdmin>
        ),
        children: [
          {
            index: true,
            element: (
              <LazyRoute>
                <AdminOverviewPage />
              </LazyRoute>
            ),
          },
          {
            path: 'review',
            element: (
              <LazyRoute>
                <AdminReviewPage />
              </LazyRoute>
            ),
          },
          {
            path: 'map',
            element: (
              <LazyRoute>
                <AdminMapPage />
              </LazyRoute>
            ),
          },
          {
            path: 'analytics',
            element: (
              <LazyRoute>
                <AdminAnalyticsPage />
              </LazyRoute>
            ),
          },
          {
            path: 'participants',
            element: (
              <LazyRoute>
                <AdminParticipantsPage />
              </LazyRoute>
            ),
          },
          {
            path: 'system',
            element: (
              <LazyRoute>
                <AdminSystemPage />
              </LazyRoute>
            ),
          },
        ],
      },
    ],
  },
])
