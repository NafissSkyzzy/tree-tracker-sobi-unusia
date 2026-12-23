export interface AdminProfile {
  id: string
  displayName: string
  organization: string | null
  createdAt: string
}

export type AdminAuthStatus =
  | 'unconfigured'
  | 'loading'
  | 'unauthenticated'
  | 'authenticated'
  | 'error'

export interface AdminAuthState {
  status: AdminAuthStatus
  userId: string | null
  email: string | null
  profile: AdminProfile | null
  errorMessage: string | null
}
