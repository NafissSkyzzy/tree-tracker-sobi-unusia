import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './Button'
import { ErrorState } from './ErrorState'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan tampilan yang tidak terduga.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled application error:', error, info.componentStack)
  }

  private handleReload = (): void => {
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
          <ErrorState
            title="Aplikasi gagal ditampilkan"
            message={this.state.errorMessage ?? 'Muat ulang halaman untuk mencoba lagi.'}
            action={
              <Button variant="secondary" onClick={this.handleReload}>
                Muat ulang halaman
              </Button>
            }
          />
        </main>
      )
    }

    return this.props.children
  }
}
