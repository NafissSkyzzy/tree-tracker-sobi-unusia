// Minimal TypeScript declarations for Google Identity Services (GIS) OAuth 2.0 Token Model.
// Loaded lazily at runtime only when an admin initiates Google Drive connection.

export interface GoogleTokenResponse {
  access_token?: string
  expires_in?: number | string
  token_type?: string
  scope?: string
  error?: string
  error_description?: string
  error_uri?: string
}

export interface GoogleTokenError {
  type?: string
  message?: string
}

export interface GoogleOverridableTokenClientConfig {
  prompt?: '' | 'none' | 'consent' | 'select_account'
  scope?: string
  hint?: string
}

export interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: GoogleOverridableTokenClientConfig) => void
}

export interface GoogleTokenClientConfig {
  client_id: string
  scope: string
  callback: (response: GoogleTokenResponse) => void
  error_callback?: (error: GoogleTokenError) => void
}

export interface GoogleAccountsOAuth2 {
  initTokenClient: (config: GoogleTokenClientConfig) => GoogleTokenClient
  revoke: (token: string, done?: () => void) => void
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2
      }
    }
  }
}
