import { Navigate, Route, Routes } from 'react-router-dom'
import Landing from './pages/patient/Landing'
import ClinicSetupRequest from './pages/clinic/ClinicSetupRequest'
import JoinQueue from './pages/patient/JoinQueue'
import WaitingBoard from './pages/patient/WaitingBoard'
import Login from './pages/staff/Login'
import Doctor from './pages/staff/Doctor'
import Receptionist from './pages/staff/Receptionist'
import StaffManagement from './pages/admin/StaffManagement'
import PlatformClinics from './pages/admin/PlatformClinics'
import AcceptInvite from './pages/staff/AcceptInvite'
import ProtectedRoute from './auth/ProtectedRoute'
import { AuthProvider } from './auth/AuthContext.jsx'

function App() {
  return (
    <AuthProvider>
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
    </AuthProvider>
  )
}

export default App
