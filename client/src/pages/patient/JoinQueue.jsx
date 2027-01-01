import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import api from '../../api'
import { isValidPhoneNumber } from '../../utils/validation'

function JoinQueue() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState(searchParams.get('mode') === 'view' ? 'view' : 'join')
  const [clinicSlug, setClinicSlug] = useState(searchParams.get('clinic') || '')
  const [clinics, setClinics] = useState([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [loadingClinics, setLoadingClinics] = useState(true)

  useEffect(() => {
    let active = true
    api.get('/clinics/public')
      .then(({ data }) => {
        if (active) setClinics(data.clinics)
      })
      .catch(() => {
        if (active) setError('Unable to load active clinics. Please refresh and try again.')
      })
      .finally(() => {
        if (active) setLoadingClinics(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleViewQueue = (event) => {
    event.preventDefault()
    setError('')
    if (!clinicSlug) {
      setError('Select a clinic to view its queue.')
      return
    }
    const query = new URLSearchParams({ clinic: clinicSlug })
    if (token.trim()) {
      query.set('token', token.trim().toUpperCase())
    }
    navigate(`/waiting?${query.toString()}`)
  }

  const handleJoinQueue = async (event) => {
    event.preventDefault()
    setError('')
    if (!clinicSlug) {
      setError('Select a clinic to join its queue.')
      return
    }
    if (!isValidPhoneNumber(phone)) {
      setError('Phone number must be exactly 10 digits and start with 6-9.')
      return
    }
    setSubmitting(true)
    try {
      const { data } = await api.post(`/clinics/${encodeURIComponent(clinicSlug)}/queue`, { name, phone })
      navigate(`/waiting?clinic=${encodeURIComponent(data.clinic.slug)}&token=${encodeURIComponent(data.token)}`)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to join the queue. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen px-6 py-10" style={{ background: '#faf9ff' }}>
      <div className="max-w-xl mx-auto">
        <Link to="/" className="font-bold text-xl" style={{ color: '#630ed4' }}>Medi-Q</Link>
        <section className="mt-8 bg-white rounded-2xl p-7" style={{ border: '1px solid #ede9fb' }}>
          <h1 className="text-3xl font-bold text-gray-900">Clinic queue</h1>
          <div className="flex gap-2 mt-5 mb-6" role="tablist" aria-label="Queue options">
            <button type="button" role="tab" aria-selected={mode === 'join'} onClick={() => { setMode('join'); setError('') }} className={`px-4 py-2 rounded-lg text-sm font-semibold ${mode === 'join' ? 'text-white' : 'text-purple-700 bg-purple-50'}`} style={mode === 'join' ? { background: '#7c3aed' } : undefined}>
              Join queue
            </button>
            <button type="button" role="tab" aria-selected={mode === 'view'} onClick={() => { setMode('view'); setError('') }} className={`px-4 py-2 rounded-lg text-sm font-semibold ${mode === 'view' ? 'text-white' : 'text-purple-700 bg-purple-50'}`} style={mode === 'view' ? { background: '#7c3aed' } : undefined}>
              View live queue
            </button>
          </div>
          {mode === 'join' ? (
            <>
              <p className="text-gray-500 text-sm mb-6">Select your clinic and enter your details to get a queue token. No account is needed. Your name and phone are visible only to authorized clinic staff.</p>
          <form onSubmit={handleJoinQueue}>
            <label htmlFor="clinic-code" className="block text-sm font-semibold text-gray-700 mb-2">Clinic</label>
            <select id="clinic-code" required value={clinicSlug} onChange={(event) => setClinicSlug(event.target.value)} disabled={loadingClinics || !clinics.length} className="w-full px-4 py-3 rounded-lg mb-4" style={{ border: '1px solid #ede9fb', background: '#faf9ff' }}>
              <option value="">{loadingClinics ? 'Loading clinics…' : 'Select a clinic'}</option>
              {clinics.map((clinic) => <option key={clinic.slug} value={clinic.slug}>{clinic.name}</option>)}
            </select>
            <label htmlFor="patient-name" className="block text-sm font-semibold text-gray-700 mb-2">Full name</label>
            <input id="patient-name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="w-full px-4 py-3 rounded-lg mb-4" style={{ border: '1px solid #ede9fb', background: '#faf9ff' }} />
            <label htmlFor="patient-phone" className="block text-sm font-semibold text-gray-700 mb-2">Phone number</label>
            <input id="patient-phone" type="tel" inputMode="numeric" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="9876543210" className="w-full px-4 py-3 rounded-lg mb-5" style={{ border: '1px solid #ede9fb', background: '#faf9ff' }} />
            {error && <p role="alert" className="text-sm text-red-700 mb-4">{error}</p>}
            <button type="submit" disabled={submitting} className="w-full py-3 rounded-lg text-white font-semibold disabled:opacity-60" style={{ background: 'linear-gradient(135deg,#7c3aed,#a78bfa)' }}>
              {submitting ? 'Joining…' : 'Join queue'}
            </button>
          </form>
            </>
          ) : (
            <>
              <p className="text-gray-500 text-sm mb-6">Select a clinic to view its public live queue. Add your token to see your personal status and estimated wait.</p>
              <form onSubmit={handleViewQueue}>
                <label htmlFor="view-clinic-code" className="block text-sm font-semibold text-gray-700 mb-2">Clinic</label>
                <select id="view-clinic-code" required value={clinicSlug} onChange={(event) => setClinicSlug(event.target.value)} disabled={loadingClinics || !clinics.length} className="w-full px-4 py-3 rounded-lg mb-4" style={{ border: '1px solid #ede9fb', background: '#faf9ff' }}>
                  <option value="">{loadingClinics ? 'Loading clinics…' : 'Select a clinic'}</option>
                  {clinics.map((clinic) => <option key={clinic.slug} value={clinic.slug}>{clinic.name}</option>)}
                </select>
                <label htmlFor="patient-token" className="block text-sm font-semibold text-gray-700 mb-2">Your token <span className="font-normal text-gray-500">(optional)</span></label>
                <input id="patient-token" maxLength={32} value={token} onChange={(event) => setToken(event.target.value)} placeholder="for example, MQ-012" className="w-full px-4 py-3 rounded-lg mb-5" style={{ border: '1px solid #ede9fb', background: '#faf9ff' }} />
                {error && <p role="alert" className="text-sm text-red-700 mb-4">{error}</p>}
                <button type="submit" className="w-full py-3 rounded-lg text-white font-semibold" style={{ background: 'linear-gradient(135deg,#7c3aed,#a78bfa)' }}>
                  View live queue
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

export default JoinQueue
