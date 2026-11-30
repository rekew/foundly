import { StrictMode } from 'react'
import { BrowserRouter } from 'react-router'

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { StatusCodes } from 'http-status-codes'
import { Provider as JotaiProvider } from 'jotai'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'

import './index.css'

import App from './App.jsx'
import { AuthSync } from './features/auth/AuthSync'
import { PreferencesSync } from './features/preferences/PreferencesSync'
import { PwaUpdater } from './features/pwa/PwaUpdater'
import { store } from './store'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      refetchOnWindowFocus: false,
      // Always try the request, even offline: the service worker may answer
      // from its cache. If it can't, fail fast (no retries while offline) so
      // the page shows the offline notice instead of spinning.
      networkMode: 'offlineFirst',
      retry: (count, error) =>
        onlineManager.isOnline() &&
        // 4xx means the request itself is wrong; retrying won't help.
        !(
          error?.status >= StatusCodes.BAD_REQUEST &&
          error?.status < StatusCodes.INTERNAL_SERVER_ERROR
        ) &&
        count < 2,
    },
    mutations: {
      // Don't silently queue changes while offline; fail and say so.
      networkMode: 'always',
    },
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <JotaiProvider store={store}>
      <QueryClientProvider client={queryClient}>
        <AuthSync />
        <PreferencesSync />
        <PwaUpdater />
        <BrowserRouter>
          <App />
          <Toaster position="top-center" richColors closeButton />
        </BrowserRouter>
      </QueryClientProvider>
    </JotaiProvider>
  </StrictMode>,
)
