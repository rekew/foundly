import { lazy } from 'react'
import { Route, Routes } from 'react-router'

import { RootLayout } from './app/layouts/RootLayout'
import { RequireAuth } from './features/auth/RequireAuth'
import { HomePage } from './pages/HomePage'
import { ItemsPage } from './pages/ItemsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { OfflinePage } from './pages/OfflinePage'

/**
 * Pages other than Home, Items, 404 and Offline are split into their own chunks and loaded on
 * first visit. RootLayout wraps the outlet in <Suspense> (spinner) and an
 * error boundary (failed downloads). Pages use named exports, so map the
 * export to `default` for React.lazy.
 */
const page = (load, name) =>
  lazy(() => load().then((module) => ({ default: module[name] })))

const AboutPage = page(() => import('./pages/AboutPage'), 'AboutPage')
const AuthPage = page(() => import('./pages/AuthPage'), 'AuthPage')
const DashboardPage = page(
  () => import('./pages/DashboardPage'),
  'DashboardPage',
)
const ItemPage = page(() => import('./pages/ItemPage'), 'ItemPage')
const NewItemPage = page(() => import('./pages/ItemFormPage'), 'NewItemPage')
const EditItemPage = page(() => import('./pages/ItemFormPage'), 'EditItemPage')
const ProfilePage = page(() => import('./pages/ProfilePage'), 'ProfilePage')
const ReportsPage = page(() => import('./pages/ReportsPage'), 'ReportsPage')
const ReportPage = page(() => import('./pages/ReportPage'), 'ReportPage')
const NewReportPage = page(
  () => import('./pages/ReportFormPage'),
  'NewReportPage',
)
const EditReportPage = page(
  () => import('./pages/ReportFormPage'),
  'EditReportPage',
)

const protect = (element) => <RequireAuth>{element}</RequireAuth>

export default function App() {
  return (
    <Routes>
      <Route element={<RootLayout />}>
        <Route index element={<HomePage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="items" element={<ItemsPage />} />
        <Route path="items/new" element={protect(<NewItemPage />)} />
        <Route path="items/:id" element={<ItemPage />} />
        <Route path="items/:id/edit" element={protect(<EditItemPage />)} />
        <Route path="dashboard" element={protect(<DashboardPage />)} />
        <Route path="profile" element={protect(<ProfilePage />)} />
        <Route path="reports" element={protect(<ReportsPage />)} />
        <Route path="reports/new" element={protect(<NewReportPage />)} />
        <Route path="reports/:id" element={protect(<ReportPage />)} />
        <Route path="reports/:id/edit" element={protect(<EditReportPage />)} />
        {/* Kept out of the lazy chunks: it must render with no network. */}
        <Route path="offline" element={<OfflinePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
