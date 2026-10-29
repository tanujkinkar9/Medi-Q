import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'

const roleHome = {
  'platform-admin': '/platform',
  'clinic-admin': '/staffmanagement',
  doctor: '/doctor',
  receptionist: '/receptionist'
}

function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const user = await login({ email, password })
      navigate(roleHome[user.role] || '/', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6" style={{ background: 'linear-gradient(to bottom, #f3ecfb, #ffffff)' }}>
      <div className="text-center mb-8">
        <span className="text-4xl" aria-hidden="true">🏥</span>
        <h1 className="text-2xl font-bold mt-2" style={{ color: '#7c3aed' }}>Medi-Q staff sign in</h1>
        <p className="text-gray-500 text-sm mt-1">Use the account created by your clinic administrator.</p>
      </div>
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-8 w-full max-w-md" style={{ border: '1px solid #ede9fb' }}>
        {location.state?.message && <p role="status" className="text-sm text-green-700 mb-4">{location.state.message}</p>}
        <label className="block text-sm font-semibold text-gray-700 mb-2" htmlFor="email">Email address</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="w-full px-4 py-3 rounded-lg mb-5 outline-none"
          style={{ border: '1px solid #ede9fb', background: '#faf9ff' }}
        />
        <label className="block text-sm font-semibold text-gray-700 mb-2" htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full px-4 py-3 rounded-lg mb-5 outline-none"
          style={{ border: '1px solid #ede9fb', background: '#faf9ff' }}
        />
        {error && <p role="alert" className="text-sm text-red-700 mb-4">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-lg text-white font-semibold disabled:opacity-60"
          style={{ background: 'linear-gradient(135deg,#7c3aed,#a78bfa)' }}
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}

export default Login
