import { lazy } from 'react'

export const LandingPage = lazy(() =>
  import('@/features/landing/pages/LandingPage').then((m) => ({ default: m.LandingPage })),
)
export const WorkspaceHubPage = lazy(() =>
  import('@/pages/WorkspaceHubPage').then((m) => ({ default: m.WorkspaceHubPage })),
)
export const DesignSystemPage = lazy(() =>
  import('@/pages/DesignSystemPage').then((m) => ({ default: m.DesignSystemPage })),
)
export const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
)

export const ParticipantHomePage = lazy(() =>
  import('@/features/participant/pages/ParticipantHomePage').then((m) => ({
    default: m.ParticipantHomePage,
  })),
)
export const ParticipantNewTreePage = lazy(() =>
  import('@/features/participant/pages/ParticipantNewTreePage').then((m) => ({
    default: m.ParticipantNewTreePage,
  })),
)
export const ParticipantRecordsPage = lazy(() =>
  import('@/features/participant/pages/ParticipantRecordsPage').then((m) => ({
    default: m.ParticipantRecordsPage,
  })),
)
export const ParticipantMapPage = lazy(() =>
  import('@/features/participant/pages/ParticipantMapPage').then((m) => ({
    default: m.ParticipantMapPage,
  })),
)
export const ParticipantRegisterPage = lazy(() =>
  import('@/features/registration/pages/ParticipantRegisterPage').then((m) => ({
    default: m.ParticipantRegisterPage,
  })),
)

export const AdminLoginPage = lazy(() =>
  import('@/features/admin/pages/AdminLoginPage').then((m) => ({
    default: m.AdminLoginPage,
  })),
)
export const AdminOverviewPage = lazy(() =>
  import('@/features/admin/pages/AdminOverviewPage').then((m) => ({
    default: m.AdminOverviewPage,
  })),
)
export const AdminReviewPage = lazy(() =>
  import('@/features/admin/pages/AdminReviewPage').then((m) => ({
    default: m.AdminReviewPage,
  })),
)
export const AdminMapPage = lazy(() =>
  import('@/features/admin/pages/AdminMapPage').then((m) => ({
    default: m.AdminMapPage,
  })),
)
export const AdminAnalyticsPage = lazy(() =>
  import('@/features/admin/pages/AdminAnalyticsPage').then((m) => ({
    default: m.AdminAnalyticsPage,
  })),
)
export const AdminParticipantsPage = lazy(() =>
  import('@/features/admin/pages/AdminParticipantsPage').then((m) => ({
    default: m.AdminParticipantsPage,
  })),
)
export const AdminExportPage = lazy(() =>
  import('@/features/admin/pages/AdminExportPage').then((m) => ({
    default: m.AdminExportPage,
  })),
)
export const AdminSystemPage = lazy(() =>
  import('@/features/admin/pages/AdminSystemPage').then((m) => ({
    default: m.AdminSystemPage,
  })),
)
