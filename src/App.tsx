import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from './features/auth/hooks/useAuth'
import DashboardLayout from './components/layout/DashboardLayout'
import PublicLayout from './components/layout/PublicLayout'
import { ErrorBoundary } from './components/ErrorBoundary'
import { CircularProgress, Box } from '@mui/material'
import { UserRole } from './domain/models/User'
import {
    ADMIN_ROLES,
    PLATFORM_OWNER_ROLES,
} from './config/sidebarPermissions'

/**
 * Map of route prefix → i18n key under `pageTitles.*`.
 *
 * `document.title` is composed as `t('pageTitles.<key>') + ' — FIVUCSAS'`
 * so it stays localized when the user toggles language. Adding a new
 * route? Add it here AND in en.json/tr.json under `pageTitles`.
 */
const PAGE_TITLE_KEYS: Record<string, string> = {
    '/': 'dashboard',
    '/users': 'users',
    '/tenants': 'tenants',
    '/roles': 'roles',
    '/auth-flows': 'authFlows',
    '/auth-sessions': 'authSessions',
    '/devices': 'devices',
    '/enrollments': 'enrollments',
    '/user-enrollment': 'userEnrollment',
    '/enrollment': 'enrollment',
    '/biometric-tools': 'biometricTools',
    '/biometric-puzzles': 'biometricPuzzles',
    '/auth-methods-testing': 'authMethodsTesting',
    '/widget-demo': 'widgetDemo',
    '/widget-auth': 'widgetAuth',
    '/face-demo': 'faceDemo',
    '/developer-portal': 'developerPortal',
    '/verification-flows': 'verificationFlows',
    '/verification-dashboard': 'verificationDashboard',
    '/verification-sessions': 'verificationSessions',
    '/audit-logs': 'auditLogs',
    '/analytics': 'analytics',
    '/guests': 'guests',
    '/settings': 'settings',
    '/my-profile': 'myProfile',
    '/login': 'login',
    '/register': 'register',
    '/forgot-password': 'forgotPassword',
    '/reset-password': 'resetPassword',
    '/terms': 'terms',
    '/privacy': 'privacy',
    '/devbench': 'devbench',
    '/author-trial': 'authorTrial',
    '/author-trial/bonafide': 'authorTrialBonafide',
}

function PageTitle() {
    const location = useLocation()
    const { t, i18n } = useTranslation()

    useEffect(() => {
        const base = '/' + location.pathname.split('/').filter(Boolean)[0]
        const key =
            PAGE_TITLE_KEYS[location.pathname] ??
            PAGE_TITLE_KEYS[base] ??
            'default'
        const title = t(`pageTitles.${key}`)
        document.title = key === 'default' ? title : `${title} — FIVUCSAS`
        // i18n.language is included so the title re-renders on locale change
    }, [location.pathname, t, i18n.language])

    // Keep <html lang> in sync with i18next so native date pickers use correct locale
    useEffect(() => {
        document.documentElement.lang = i18n.language
        i18n.on('languageChanged', (lng) => { document.documentElement.lang = lng })
        return () => { i18n.off('languageChanged') }
    }, [i18n])

    return null
}

// Lazy load pages for code splitting
const LoginPage = lazy(() => import('./features/auth/components/LoginPage'))
const RegisterPage = lazy(() => import('./features/auth/components/RegisterPage'))
const DashboardPage = lazy(() => import('./features/dashboard/components/DashboardPage'))
const UsersListPage = lazy(() => import('./features/users/components/UsersListPage'))
const UserDetailsPage = lazy(() => import('./pages/UserDetailsPage'))
const UserFormPage = lazy(() => import('./pages/UserFormPage'))
const TenantsListPage = lazy(() => import('./pages/TenantsListPage'))
const TenantFormPage = lazy(() => import('./pages/TenantFormPage'))
const EnrollmentsListPage = lazy(() => import('./pages/EnrollmentsListPage'))
const EnrollmentDetailsPage = lazy(() => import('./pages/EnrollmentDetailsPage'))
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const RolesListPage = lazy(() => import('./pages/RolesListPage'))
const RoleFormPage = lazy(() => import('./pages/RoleFormPage'))
const AuthFlowsPage = lazy(() => import('./features/authFlows/components/AuthFlowsPage'))
const DevicesPage = lazy(() => import('./pages/DevicesPage'))
const AuthSessionsPage = lazy(() => import('./pages/AuthSessionsPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const GuestsPage = lazy(() => import('./pages/GuestsPage'))
const BiometricEnrollmentPage = lazy(() => import('./features/auth/components/EnrollmentPage'))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'))
const AcceptInvitePage = lazy(() => import('./pages/AcceptInvitePage'))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'))
const BiometricToolsPage = lazy(() => import('./pages/BiometricToolsPage'))
const BiometricPuzzlesPage = lazy(() => import('./pages/BiometricPuzzlesPage'))
const AuthMethodsTestingPage = lazy(() => import('./pages/AuthMethodsTestingPage'))
const WidgetDemoPage = lazy(() => import('./pages/WidgetDemoPage'))
const DeveloperPortalPage = lazy(() => import('./pages/DeveloperPortalPage'))
const VerificationFlowBuilderPage = lazy(() => import('./pages/VerificationFlowBuilderPage'))
const VerificationDashboardPage = lazy(() => import('./pages/VerificationDashboardPage'))
const VerificationSessionDetailPage = lazy(() => import('./pages/VerificationSessionDetailPage'))
const TermsPage = lazy(() => import('./pages/TermsPage'))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const WidgetAuthPage = lazy(() => import('./pages/WidgetAuthPage'))
const MyProfilePage = lazy(() => import('./pages/MyProfilePage'))
const FaceDemoPage = lazy(() => import('./pages/FaceDemoPage'))
const DevbenchPage = lazy(() => import('./pages/DevbenchPage'))
const AuthorTrialPage = lazy(() => import('./pages/AuthorTrialPage'))
const BonafideTrialPage = lazy(() => import('./pages/BonafideTrialPage'))

/**
 * Loading fallback for lazy-loaded components
 */
function PageLoader() {
    const { t } = useTranslation()
    return (
        <Box
            sx={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: 400,
            }}
        >
            <CircularProgress aria-label={t('a11y.loadingPage')} />
        </Box>
    )
}

/**
 * Protected Route Component
 * Uses new auth architecture with useAuth hook
 */
interface ProtectedRouteProps {
    children: React.ReactNode
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
    const { isAuthenticated, loading } = useAuth()

    if (loading) {
        return (
            <Box
                sx={{
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    minHeight: '100vh',
                }}
            >
                <CircularProgress />
            </Box>
        )
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />
    }

    return <>{children}</>
}

/**
 * Role-aware route gate.
 *
 * Non-matching roles are redirected to `/` instead of rendering the page
 * shell — this implements Rule 2 ("hide what's not allowed") at the routing
 * layer so a user who types `/tenants` in the URL bar doesn't see an empty
 * SPA frame while backend 403s fire.
 *
 * Keep in sync with `src/config/sidebarPermissions.ts` — the sidebar and
 * the route guard should always agree on what a role can reach.
 */
interface RoleRouteProps {
    children: React.ReactNode
    roles: UserRole[]
}

const RoleRoute = ({ children, roles }: RoleRouteProps) => {
    const { user } = useAuth()

    if (!user) {
        // ProtectedRoute wraps us, so this branch is belt-and-braces for
        // the edge case where the user is unloaded mid-render.
        return <Navigate to="/login" replace />
    }

    if (!roles.includes(user.role)) {
        return <Navigate to="/" replace />
    }

    return <>{children}</>
}

/**
 * Back-compat alias — existing call-sites used `<AdminRoute>` which meant
 * "any admin-ish role". Keep the name working but delegate to RoleRoute so
 * there's a single gate implementation.
 */
const AdminRoute = ({ children }: ProtectedRouteProps) => (
    <RoleRoute roles={ADMIN_ROLES}>{children}</RoleRoute>
)

function App() {
    return (
        <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
            <PageTitle />
            <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/accept-invite" element={<AcceptInvitePage />} />
                <Route path="/onboarding" element={<OnboardingPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route path="/widget-auth" element={<WidgetAuthPage />} />
                <Route path="/devbench" element={<ErrorBoundary><DevbenchPage /></ErrorBoundary>} />
                <Route path="/author-trial" element={<ErrorBoundary><AuthorTrialPage /></ErrorBoundary>} />
                <Route path="/author-trial/bonafide" element={<ErrorBoundary><BonafideTrialPage /></ErrorBoundary>} />
                <Route element={<PublicLayout />}>
                    <Route path="/terms" element={<TermsPage />} />
                    <Route path="/privacy" element={<PrivacyPage />} />
                    <Route path="/widget-demo" element={<ErrorBoundary><WidgetDemoPage /></ErrorBoundary>} />
                    <Route path="/developer-portal" element={<ErrorBoundary><DeveloperPortalPage /></ErrorBoundary>} />
                    <Route path="/face-demo" element={<ErrorBoundary><FaceDemoPage /></ErrorBoundary>} />
                </Route>

                {/* Protected Routes */}
                <Route
                    path="/"
                    element={
                        <ProtectedRoute>
                            <DashboardLayout />
                        </ProtectedRoute>
                    }
                >
                    <Route index element={<ErrorBoundary><DashboardPage /></ErrorBoundary>} />
                    {/* Users — any admin role (tenant-scoped on the backend after #23/#24) */}
                    <Route path="users" element={<AdminRoute><ErrorBoundary><UsersListPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="users/create" element={<AdminRoute><ErrorBoundary><UserFormPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="users/:id" element={<AdminRoute><ErrorBoundary><UserDetailsPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="users/:id/edit" element={<AdminRoute><ErrorBoundary><UserFormPage /></ErrorBoundary></AdminRoute>} />
                    {/* Tenants — platform owner only (Rule 2) */}
                    <Route path="tenants" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><TenantsListPage /></ErrorBoundary></RoleRoute>} />
                    <Route path="tenants/create" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><TenantFormPage /></ErrorBoundary></RoleRoute>} />
                    <Route path="tenants/:id/edit" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><TenantFormPage /></ErrorBoundary></RoleRoute>} />
                    {/* Roles / Permissions — platform owner only */}
                    <Route path="roles" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><RolesListPage /></ErrorBoundary></RoleRoute>} />
                    <Route path="roles/create" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><RoleFormPage /></ErrorBoundary></RoleRoute>} />
                    <Route path="roles/:id/edit" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><RoleFormPage /></ErrorBoundary></RoleRoute>} />
                    <Route path="auth-flows" element={<AdminRoute><ErrorBoundary><AuthFlowsPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="devices" element={<AdminRoute><ErrorBoundary><DevicesPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="auth-sessions" element={<AdminRoute><ErrorBoundary><AuthSessionsPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="enrollments" element={<AdminRoute><ErrorBoundary><EnrollmentsListPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="enrollments/:id" element={<AdminRoute><ErrorBoundary><EnrollmentDetailsPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="user-enrollment" element={<Navigate to="/enrollment" replace />} />
                    <Route path="enrollment" element={<ErrorBoundary><BiometricEnrollmentPage /></ErrorBoundary>} />
                    <Route path="biometric-tools" element={<ErrorBoundary><BiometricToolsPage /></ErrorBoundary>} />
                    <Route path="biometric-puzzles" element={<ErrorBoundary><BiometricPuzzlesPage /></ErrorBoundary>} />
                    <Route path="auth-methods-testing" element={<ErrorBoundary><AuthMethodsTestingPage /></ErrorBoundary>} />
                    <Route path="card-detection" element={<Navigate to="/biometric-tools" replace />} />
                    <Route path="face-search" element={<Navigate to="/biometric-tools" replace />} />
                    <Route path="voice-search" element={<Navigate to="/biometric-tools" replace />} />
                    <Route path="nfc-enrollment" element={<Navigate to="/biometric-tools" replace />} />
                    <Route path="verification-flows" element={<AdminRoute><ErrorBoundary><VerificationFlowBuilderPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="verification-dashboard" element={<AdminRoute><ErrorBoundary><VerificationDashboardPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="verification-sessions/:id" element={<AdminRoute><ErrorBoundary><VerificationSessionDetailPage /></ErrorBoundary></AdminRoute>} />
                    {/* Audit logs / Analytics — cross-tenant surfaces, platform owner only */}
                    <Route path="audit-logs" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><AuditLogsPage /></ErrorBoundary></RoleRoute>} />
                    <Route path="guests" element={<AdminRoute><ErrorBoundary><GuestsPage /></ErrorBoundary></AdminRoute>} />
                    <Route path="analytics" element={<RoleRoute roles={PLATFORM_OWNER_ROLES}><ErrorBoundary><AnalyticsPage /></ErrorBoundary></RoleRoute>} />
                    <Route path="my-profile" element={<ErrorBoundary><MyProfilePage /></ErrorBoundary>} />
                    <Route path="settings" element={<ErrorBoundary><SettingsPage /></ErrorBoundary>} />
                </Route>

                {/* Catch all - redirect to dashboard */}
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Suspense>
        </ErrorBoundary>
    )
}

export default App
