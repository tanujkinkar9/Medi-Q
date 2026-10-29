import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Sidebar from '../../components/Sidebar'
import api from '../../api'

function PlatformClinics() {
  const [clinics, setClinics] = useState([])
  const [clinicRequests, setClinicRequests] = useState([])
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [invitationUrl, setInvitationUrl] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [reviewingRequestId, setReviewingRequestId] = useState('')

  const loadClinics = useCallback(async () => {
    try {
      const { data } = await api.get('/platform/clinics')
      setClinics(data)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load clinics.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadClinicRequests = useCallback(async () => {
    try {
      const { data } = await api.get('/platform/clinic-requests')
      setClinicRequests(data)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load clinic setup requests.')
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/platform/clinics'),
      api.get('/platform/clinic-requests')
    ])
      .then(([clinicsResponse, requestsResponse]) => {
        if (active) {
          setClinics(clinicsResponse.data)
          setClinicRequests(requestsResponse.data)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load clinics.')
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [])

  const handleCreate = async (event) => {
    event.preventDefault()
    setError('')
    setInvitationUrl('')
    setSubmitting(true)
    try {
      const { data } = await api.post('/platform/clinics', { name, slug, adminEmail })
      setInvitationUrl(data.invitationUrl)
      setName('')
      setSlug('')
      setAdminEmail('')
      await loadClinics()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to create the clinic.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleApproveRequest = async (request) => {
    setError('')
    setInvitationUrl('')
    setReviewingRequestId(request._id)
    try {
      const { data } = await api.post(`/platform/clinic-requests/${encodeURIComponent(request._id)}/approve`)
      setInvitationUrl(data.invitationUrl)
      await Promise.all([loadClinics(), loadClinicRequests()])
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to approve this clinic request.')
    } finally {
      setReviewingRequestId('')
    }
  }

  const handleDismissRequest = async (request) => {
    if (!window.confirm(`Dismiss the setup request for ${request.clinicName}? This removes the pending request.`)) {
      return
    }

    setError('')
    setReviewingRequestId(request._id)
    try {
      await api.delete(`/platform/clinic-requests/${encodeURIComponent(request._id)}`)
      await loadClinicRequests()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to dismiss this clinic request.')
    } finally {
      setReviewingRequestId('')
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row" style={{ background: '#faf9ff' }}>
      <Sidebar activeLink="Clinics" />
      <main className="min-w-0 flex-1 p-5 sm:p-6 lg:p-10">
        <h1 className="text-3xl font-bold text-gray-900">Platform clinics</h1>
        <p className="text-gray-500 mt-1 mb-7">Create clinic tenants and issue a one-time invitation to each clinic administrator.</p>
        {error && <p role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-700">{error}</p>}
        {invitationUrl && (
          <section className="p-5 mb-6 rounded-xl bg-green-50 border border-green-200">
            <h2 className="font-semibold text-green-900">Clinic administrator invitation ready to share securely.</h2>
            <p className="text-sm text-green-800 mt-1">It expires in 48 hours and can be used once. Email delivery is not configured.</p>
            <input readOnly value={invitationUrl} aria-label="One-time clinic administrator invitation link" className="w-full mt-3 p-3 rounded-lg bg-white border border-green-200" onFocus={(event) => event.target.select()} />
          </section>
        )}
        <div className="grid gap-6 xl:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
          <form onSubmit={handleCreate} className="bg-white rounded-2xl p-6 h-fit" style={{ border: '1px solid #ede9fb' }}>
            <h2 className="font-semibold text-gray-900 mb-4">Add clinic</h2>
            <label htmlFor="clinic-name" className="block text-sm font-medium mb-1">Clinic name</label>
            <input id="clinic-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
            <label htmlFor="clinic-slug" className="block text-sm font-medium mb-1">Clinic URL code (optional)</label>
            <input id="clinic-slug" maxLength={120} value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="generated from name if blank" className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
            <label htmlFor="admin-email" className="block text-sm font-medium mb-1">Clinic administrator email</label>
            <input id="admin-email" type="email" required maxLength={254} value={adminEmail} onChange={(event) => setAdminEmail(event.target.value)} className="w-full p-3 rounded-lg mb-5 border border-purple-100" />
            <button type="submit" disabled={submitting} className="w-full py-3 rounded-lg text-white font-semibold disabled:opacity-60" style={{ background: '#7c3aed' }}>
              {submitting ? 'Creating…' : 'Create clinic invitation'}
            </button>
          </form>
          <section className="bg-white rounded-2xl overflow-hidden" style={{ border: '1px solid #ede9fb' }}>
            <h2 className="font-semibold p-5">Clinics</h2>
            {loading ? <p className="p-5 text-gray-500">Loading…</p> : clinics.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-purple-50 text-xs uppercase text-gray-500">
                    <tr><th className="px-5 py-3">Clinic</th><th className="px-5 py-3">Patient queue code</th><th className="px-5 py-3">Status</th></tr>
                  </thead>
                  <tbody>
                    {clinics.map((clinic) => (
                      <tr key={clinic._id} className="border-t border-gray-100">
                        <td className="px-5 py-4 font-medium">{clinic.name}</td>
                        <td className="px-5 py-4">
                          <Link to={`/join?clinic=${encodeURIComponent(clinic.slug)}`} className="font-medium" style={{ color: '#7c3aed' }}>
                            {clinic.slug}
                          </Link>
                        </td>
                        <td className="px-5 py-4 capitalize">{clinic.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="p-5 text-gray-500">No clinics have been created.</p>}
          </section>
        </div>
        <section className="mt-8 overflow-hidden rounded-2xl bg-white" style={{ border: '1px solid #ede9fb' }}>
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <h2 className="font-semibold text-gray-900">Clinic setup requests</h2>
              <p className="mt-1 text-sm text-gray-500">Review each request before creating a clinic or sending an administrator invitation.</p>
            </div>
            <span className="text-sm text-gray-500">{clinicRequests.length} pending</span>
          </div>
          {loading ? <p className="p-5 text-gray-500">Loading requests…</p> : clinicRequests.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-purple-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Clinic</th>
                    <th className="px-5 py-3">Administrator contact</th>
                    <th className="px-5 py-3">Requested</th>
                    <th className="px-5 py-3">Review</th>
                  </tr>
                </thead>
                <tbody>
                  {clinicRequests.map((request) => (
                    <tr key={request._id} className="border-t border-gray-100">
                      <td className="px-5 py-4">
                        <p className="font-medium">{request.clinicName}</p>
                        <p className="text-sm text-gray-500">{request.slug}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p>{request.adminName}</p>
                        <p className="text-sm text-gray-500">{request.adminEmail}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600">{new Date(request.createdAt).toLocaleDateString()}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={reviewingRequestId === request._id}
                            onClick={() => handleApproveRequest(request)}
                            className="text-sm font-semibold text-purple-700 disabled:opacity-50"
                          >
                            {reviewingRequestId === request._id ? 'Working…' : 'Approve & invite'}
                          </button>
                          <button
                            type="button"
                            disabled={reviewingRequestId === request._id}
                            onClick={() => handleDismissRequest(request)}
                            className="text-sm font-semibold text-red-700 disabled:opacity-50"
                          >
                            Dismiss
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="p-5 text-gray-500">No clinic setup requests are waiting for review.</p>}
        </section>
      </main>
    </div>
  )
}

export default PlatformClinics
