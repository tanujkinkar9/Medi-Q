import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import api from '../../api'

function AcceptInvite() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const navigate = useNavigate()
  const [invitation, setInvitation] = useState(null)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    api.get(`/auth/invitations/${encodeURIComponent(token)}`)
      .then(({ data }) => {
        setInvitation(data)
        setName(data.name || '')
      })
      .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to verify this invitation.'))
      .finally(() => setLoading(false))
  }, [token])

  const handleAccept = async (event) => {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await api.post(`/auth/invitations/${encodeURIComponent(token)}/accept`, { name, password })
      navigate('/login', { replace: true, state: { message: 'Invitation accepted. Sign in with your new account.' } })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to accept this invitation.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6" style={{ background: '#faf9ff' }}>
      <section className="w-full max-w-lg bg-white rounded-2xl p-8" style={{ border: '1px solid #ede9fb' }}>
        <Link to="/" className="font-bold" style={{ color: '#7c3aed' }}>Medi-Q</Link>
        <h1 className="text-2xl font-bold mt-4">Accept staff invitation</h1>
        {loading ? <p className="mt-4 text-gray-500">Checking invitation…</p> : invitation ? (
          <>
            <p className="mt-2 text-gray-600">Join {invitation.clinicName} as {invitation.role}. Account email: <strong>{invitation.email}</strong>.</p>
            <form onSubmit={handleAccept} className="mt-6">
              <label htmlFor="invite-name" className="block text-sm font-medium mb-1">Full name</label>
              <input id="invite-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
              <label htmlFor="invite-password" className="block text-sm font-medium mb-1">Create a password (15 characters minimum)</label>
              <input id="invite-password" type="password" required minLength={15} maxLength={72} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
              <label htmlFor="invite-confirm" className="block text-sm font-medium mb-1">Confirm password</label>
              <input id="invite-confirm" type="password" required minLength={15} maxLength={72} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
              {error && <p role="alert" className="text-sm text-red-700 mb-4">{error}</p>}
              <button type="submit" disabled={submitting} className="w-full py-3 rounded-lg text-white font-semibold disabled:opacity-60" style={{ background: '#7c3aed' }}>
                {submitting ? 'Creating account…' : 'Accept invitation'}
              </button>
            </form>
          </>
        ) : <p role="alert" className="mt-4 text-red-700">{error}</p>}
      </section>
    </main>
  )
}

export default AcceptInvite
