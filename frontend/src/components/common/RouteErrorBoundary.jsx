import { Component } from 'react'

import { OfflineNotice } from '../../features/pwa/OfflineNotice'
import { ErrorState } from './ErrorState'

/**
 * Catches errors while rendering a page, including a lazy page whose code
 * failed to download (offline, or a new deploy replaced the old files).
 * `resetKey` (the URL) clears the error when the user navigates elsewhere.
 */
export class RouteErrorBoundary extends Component {
  state = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error) {
    return { error }
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey }
    }
    return null
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return <OfflineNotice onRetry={() => window.location.reload()} />
    }
    const chunkFailed =
      /dynamically imported module|Loading chunk|import/i.test(
        String(error?.message),
      )
    return (
      <ErrorState
        error={{
          message: chunkFailed
            ? 'This page could not be loaded. Check your connection and try again.'
            : 'Something went wrong while showing this page.',
        }}
        onRetry={() => window.location.reload()}
      />
    )
  }
}
