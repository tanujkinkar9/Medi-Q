import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

function Sidebar({ activeLink }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const links = user?.role === 'platform-admin'
    ? [['Clinics', '/platform']]
    : user?.role === 'clinic-admin'
      ? [['Staff Management', '/staffmanagement'], ['Reception dashboard', '/receptionist']]
      : user?.role === 'doctor'
        ? [['Doctor Queue', '/doctor']]
        : [['Reception dashboard', '/receptionist']]

  const handleLogout = async () => {
    setError('')
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (logoutError) {
      setError(logoutError.response?.data?.message || 'Unable to sign out. Please try again.')
    }
  }

  return (
    <aside className="w-full bg-white flex flex-col shrink-0 border-b border-purple-100 lg:w-60 lg:min-h-screen lg:border-b-0 lg:border-r">
      <div className="px-6 py-5" style={{ borderBottom: '1px solid #ede9fb' }}>
        <p className="font-bold text-sm" style={{ color: '#7c3aed' }}>Medi-Q</p>
        <p className="text-xs text-gray-500 mt-1">{user?.clinic?.name || 'Platform administration'}</p>
        <p className="text-xs text-gray-400">{user?.name} · {user?.role}</p>
      </div>
      <nav className="flex flex-wrap gap-1 px-3 py-3 lg:flex-col lg:py-4 lg:flex-1" aria-label="Staff navigation">
        {links.map(([label, path]) => (
          <Link
            key={path}
            to={path}
            className="px-3 py-2 rounded-xl text-sm"
            style={activeLink === label || (label === 'Reception dashboard' && activeLink === 'Reception Queue')
              ? { background: '#7c3aed', color: 'white', fontWeight: '600' }
              : { color: '#6b7280' }}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="px-3 py-3 lg:py-4" style={{ borderTop: '1px solid #ede9fb' }}>
        {error && <p role="alert" className="text-xs text-red-700 mb-2">{error}</p>}
        <button onClick={handleLogout} className="w-full text-left px-3 py-2 rounded-xl text-sm text-red-600 hover:bg-red-50">
          Sign out
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
