import { Navigate } from 'react-router-dom'
import { useAuth } from './useAuth'

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading, authError } = useAuth()

  if (loading) {
    return <p className="p-8 text-gray-600">Checking your session…</p>
  }
  if (authError) {
    return (
      <main className="p-8">
        <p role="alert" className="text-red-700">{authError}</p>
        <button onClick={() => window.location.reload()} className="mt-4 underline">Retry</button>
      </main>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />
  }
  return children
}

export default ProtectedRoute
