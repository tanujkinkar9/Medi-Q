import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../../api'

function WaitingBoard() {
  const [searchParams] = useSearchParams()
  const clinicSlug = searchParams.get('clinic')?.trim().toLowerCase()
  const token = searchParams.get('token')?.trim().toUpperCase()
  const [clinic, setClinic] = useState(null)
  const [queue, setQueue] = useState([])
  const [myStatus, setMyStatus] = useState(null)
  const [clinicBreakUntil, setClinicBreakUntil] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(Boolean(clinicSlug))

  const fetchQueue = useCallback(async () => {
    if (!clinicSlug) return
    let active = true
    try {
      const [clinicResponse, queueResponse] = await Promise.all([
        api.get(`/clinics/${encodeURIComponent(clinicSlug)}`),
        api.get(`/clinics/${encodeURIComponent(clinicSlug)}/queue`)
      ])
      if (active) {
        setClinic(clinicResponse.data)
        setQueue(queueResponse.data.queue)
        setClinicBreakUntil(queueResponse.data.clinicBreakUntil)
        setError('')
      }
      if (token) {
        try {
          const tokenResponse = await api.get(`/clinics/${encodeURIComponent(clinicSlug)}/queue/${encodeURIComponent(token)}`)
          if (active) setMyStatus(tokenResponse.data)
        } catch (requestError) {
          if (active) {
            setError(requestError.response?.data?.message || 'Unable to load your token status.')
          }
        }
      }
    } catch (requestError) {
      if (active) setError(requestError.response?.data?.message || 'Unable to load this clinic queue.')
    } finally {
      if (active) setLoading(false)
    }
  }, [clinicSlug, token])

  useEffect(() => {
    if (!clinicSlug) {
      return undefined
    }
    queueMicrotask(fetchQueue)
    const timer = window.setInterval(fetchQueue, 5000)
    return () => {
      window.clearInterval(timer)
    }
  }, [clinicSlug, fetchQueue])

  const activeToken = queue.find((entry) => entry.status === 'in-consultation')?.token
  const visibleError = clinicSlug ? error : 'Open this page using the link provided by your clinic.'
  const displayedBreakUntil = clinicBreakUntil || myStatus?.clinicBreakUntil
  const breakTime = displayedBreakUntil && new Date(displayedBreakUntil).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })

  return (
    <main className="min-h-screen px-5 py-8" style={{ background: '#faf9ff' }}>
      <div className="max-w-3xl mx-auto">
        <Link to="/" className="font-bold text-xl" style={{ color: '#630ed4' }}>Medi-Q</Link>
        <header className="mt-7 mb-5">
          <h1 className="text-3xl font-bold text-gray-900">{clinic?.name || 'Clinic queue'}</h1>
          <p className="text-gray-500 mt-1">Queue status refreshes automatically every five seconds.</p>
        </header>
        {visibleError && <p role="alert" className="p-4 mb-5 rounded-xl bg-red-50 text-red-700">{visibleError}</p>}
        {displayedBreakUntil && (
          <p className="mb-5 rounded-xl bg-amber-50 p-4 text-amber-900">
            Doctor is on a break until {breakTime}
          </p>
        )}
        {myStatus && (
          <section className="rounded-2xl p-6 mb-5 text-white" style={{ background: 'linear-gradient(135deg,#7c3aed,#6d28d9)' }}>
            <p className="text-sm opacity-80">Your token</p>
            <p className="text-5xl font-bold mt-1">{myStatus.token}</p>
            <p className="mt-3">Status: <span className="font-semibold">{myStatus.status}</span></p>
            {myStatus.status === 'waiting' && (
              <>
                <p className="mt-1">People ahead: {myStatus.peopleAhead}</p>
                <p className="mt-1">Estimated wait: ~{myStatus.estimatedWaitMinutes} min</p>
                {myStatus.estimatedWaitMinutes <= 1 && !displayedBreakUntil && (
                  <p className="mt-1 font-semibold">Your turn can be any time now.</p>
                )}
              </>
            )}
            {myStatus.status === 'in-consultation' && <p className="mt-1">Your consultation is in progress.</p>}
            {myStatus.status === 'in-consultation' && (
              <p className="mt-1">Estimated time remaining: ~{myStatus.consultationRemainingMinutes} min</p>
            )}
            <p className="mt-3 text-xs opacity-80">
              Estimate uses {myStatus.averageConsultationMinutes} minutes per patient ahead and may vary.
            </p>
          </section>
        )}
        {activeToken && (
          <section className="bg-white rounded-2xl p-5 mb-5" style={{ border: '1px solid #ede9fb' }}>
            <p className="text-sm text-gray-500">Currently in consultation</p>
            <p className="text-3xl font-bold mt-1" style={{ color: '#7c3aed' }}>{activeToken}</p>
          </section>
        )}
        <section className="bg-white rounded-2xl p-5" style={{ border: '1px solid #ede9fb' }}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-gray-900">Waiting tokens</h2>
            <span className="text-sm text-gray-500">{queue.filter((entry) => entry.status === 'waiting').length} waiting</span>
          </div>
          {loading ? (
            <p className="py-4 text-gray-500">Loading queue…</p>
          ) : queue.filter((entry) => entry.status === 'waiting').length ? (
            <ol className="divide-y divide-gray-100">
              {queue.filter((entry) => entry.status === 'waiting').map((entry, index) => (
                <li key={entry.token} className="flex justify-between py-3">
                  <span>{index + 1}. <strong>{entry.token}</strong></span>
                  <span className="text-sm text-gray-500">
                    {entry.status === 'in-consultation'
                      ? 'In consultation'
                      : `Est. wait: ~${entry.estimatedWaitMinutes} min`}
                  </span>
                </li>
              ))}
            </ol>
          ) : !visibleError && <p className="text-gray-500 py-4">No patients are currently waiting.</p>}
        </section>
        <p className="text-xs text-gray-500 mt-4">This public board displays tokens only. Contact reception if your token is missing or your status looks incorrect.</p>
        <Link to="/join" className="inline-block mt-5 font-semibold" style={{ color: '#7c3aed' }}>Join a queue</Link>
      </div>
    </main>
  )
}

export default WaitingBoard
