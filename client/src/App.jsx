import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './auth/ProtectedRoute'
import { AuthProvider } from './auth/AuthContext.jsx'

const Landing = lazy(() => import('./pages/patient/Landing'))
const ClinicSetupRequest = lazy(() => import('./pages/clinic/ClinicSetupRequest'))
const JoinQueue = lazy(() => import('./pages/patient/JoinQueue'))
const WaitingBoard = lazy(() => import('./pages/patient/WaitingBoard'))
const Login = lazy(() => import('./pages/staff/Login'))
const Doctor = lazy(() => import('./pages/staff/Doctor'))
const Receptionist = lazy(() => import('./pages/staff/Receptionist'))
const StaffManagement = lazy(() => import('./pages/admin/StaffManagement'))
const PlatformClinics = lazy(() => import('./pages/admin/PlatformClinics'))
const AcceptInvite = lazy(() => import('./pages/staff/AcceptInvite'))

function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<main className="p-8 text-gray-600">Loading…</main>}>
        <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/clinic-setup" element={<ClinicSetupRequest />} />
        <Route path="/login" element={<Login />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="/join" element={<JoinQueue />} />
        <Route path="/waiting" element={<WaitingBoard />} />
        <Route
          path="/doctor"
          element={
            <ProtectedRoute allowedRoles={['doctor']}>
              <Doctor />
            </ProtectedRoute>
          }
        />
        <Route
          path="/receptionist"
          element={
            <ProtectedRoute allowedRoles={['receptionist', 'clinic-admin']}>
              <Receptionist />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staffmanagement"
          element={
            <ProtectedRoute allowedRoles={['clinic-admin']}>
              <StaffManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/platform"
          element={
            <ProtectedRoute allowedRoles={['platform-admin']}>
              <PlatformClinics />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  )
}

export default App
