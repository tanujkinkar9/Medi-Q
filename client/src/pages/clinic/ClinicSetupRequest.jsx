import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api'

function ClinicSetupRequest() {
  const [clinicName, setClinicName] = useState('')
  const [clinicCode, setClinicCode] = useState('')
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await api.post('/clinics/requests', {
        clinicName,
        clinicCode,
        adminName,
        adminEmail
      })
      setSubmitted(true)
      setClinicName('')
      setClinicCode('')
      setAdminName('')
      setAdminEmail('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to send your setup request. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen px-5 py-8 sm:px-6" style={{ background: '#faf9ff' }}>
      <div className="max-w-2xl mx-auto">
        <Link to="/" className="font-bold text-xl" style={{ color: '#630ed4' }}>Medi-Q</Link>
        <section className="mt-8 rounded-2xl bg-white p-6 sm:p-8" style={{ border: '1px solid #ede9fb' }}>
          <p className="text-sm font-semibold" style={{ color: '#7c3aed' }}>For clinic owners</p>
          <h1 className="mt-2 text-3xl font-bold text-gray-900">Request clinic setup</h1>
          <p className="mt-3 text-gray-600">
            Share your clinic details with the Medi-Q platform administrator. They will review the request and, if approved, create your clinic and send a one-time administrator invitation.
          </p>
          {submitted ? (
            <div role="status" className="mt-6 rounded-xl border border-green-200 bg-green-50 p-5">
              <h2 className="font-semibold text-green-900">Your request is ready for review.</h2>
              <p className="mt-1 text-sm text-green-800">
                Setup is not automatic. Email delivery is not configured, so the platform administrator will need to contact you using the address you provided.
              </p>
              <button type="button" onClick={() => setSubmitted(false)} className="mt-4 text-sm font-semibold text-green-900 underline">
                Submit another request
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6">
              <label htmlFor="clinic-name" className="mb-1 block text-sm font-semibold text-gray-700">Clinic name</label>
              <input id="clinic-name" required maxLength={120} value={clinicName} onChange={(event) => setClinicName(event.target.value)} className="mb-4 w-full rounded-lg border border-purple-100 px-4 py-3" autoComplete="organization" />
              <label htmlFor="clinic-code" className="mb-1 block text-sm font-semibold text-gray-700">Preferred clinic code <span className="font-normal text-gray-500">(optional)</span></label>
              <input id="clinic-code" maxLength={120} value={clinicCode} onChange={(event) => setClinicCode(event.target.value)} placeholder="generated from clinic name if blank" className="mb-4 w-full rounded-lg border border-purple-100 px-4 py-3" />
              <label htmlFor="admin-name" className="mb-1 block text-sm font-semibold text-gray-700">Clinic administrator name</label>
              <input id="admin-name" required maxLength={120} value={adminName} onChange={(event) => setAdminName(event.target.value)} className="mb-4 w-full rounded-lg border border-purple-100 px-4 py-3" autoComplete="name" />
              <label htmlFor="admin-email" className="mb-1 block text-sm font-semibold text-gray-700">Administrator email</label>
              <input id="admin-email" type="email" required maxLength={254} value={adminEmail} onChange={(event) => setAdminEmail(event.target.value)} className="mb-5 w-full rounded-lg border border-purple-100 px-4 py-3" autoComplete="email" />
              {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
              <button type="submit" disabled={submitting} className="w-full rounded-lg py-3 font-semibold text-white disabled:opacity-60" style={{ background: '#7c3aed' }}>
                {submitting ? 'Sending request…' : 'Send setup request'}
              </button>
              <p className="mt-4 text-xs text-gray-500">
                Do not enter patient information here. Clinic setup requires review and does not create access immediately.
              </p>
            </form>
          )}
        </section>
      </div>
    </main>
  )
}

export default ClinicSetupRequest
