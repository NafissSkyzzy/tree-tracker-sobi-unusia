import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AdminShell, ParticipantShell } from '@/components/layout'
import { AdminAuthBoundary } from '@/features/admin/AdminAuthBoundary'
import { RequireAdmin } from '@/features/auth'
import {
  AdminAnalyticsPage,
  AdminExportPage,
  AdminLoginPage,
  AdminMapPage,
  AdminOverviewPage,
  AdminParticipantsPage,
  AdminReviewPage,
  AdminSystemPage,
  DesignSystemPage,
  LandingPage,
  NotFoundPage,
  ParticipantMapPage,
  ParticipantNewTreePage,
  ParticipantRecordsPage,
  ParticipantRegisterPage,
} from './lazyPages'
import { LazyRoute } from './LazyRoute'
import { RootLayout } from './RootLayout'

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <LazyRoute>
        <LandingPage />
      </LazyRoute>
    ),
  },
  {
    element: <RootLayout />,
    children: [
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
    element: <Navigate to="/participant/map" replace />,
  },
  {
    path: '/register',
    element: (
      <LazyRoute>
        <ParticipantRegisterPage />
      </LazyRoute>
    ),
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
            path: 'export',
            element: (
              <LazyRoute>
                <AdminExportPage />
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
