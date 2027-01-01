import { useState } from 'react'
import Sidebar from '../../components/Sidebar'
import { useStaffQueue } from '../../hooks/useStaffQueue'

function Doctor() {
  const {
    queue,
    loading,
    error,
    actionError,
    doctorBreakUntil,
    clinicBreakUntil,
    doctorHasConsultation,
    callNext,
    startBreak,
    endBreak,
    updateStatus
  } = useStaffQueue()
  const [breakDuration, setBreakDuration] = useState('15')
  const [customDuration, setCustomDuration] = useState('15')
  const currentPatient = queue.find((patient) => patient.status === 'in-consultation')
  const waiting = queue.filter((patient) => patient.status === 'waiting')
  const displayTime = (time) => new Date(time).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
  const handleStartBreak = () => {
    const duration = breakDuration === 'custom' ? Number(customDuration) : Number(breakDuration)
    startBreak(duration)
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row" style={{ background: '#faf9ff' }}>
      <Sidebar activeLink="Doctor Queue" />
      <main className="min-w-0 flex-1 p-5 sm:p-6 lg:p-10">
        <header className="flex flex-col gap-4 mb-8 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Doctor queue</h1>
            <p className="text-gray-500 mt-1">Queue refreshes automatically every five seconds.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={callNext} disabled={(!waiting.length && !doctorBreakUntil) || Boolean(currentPatient)} className="px-5 py-3 rounded-xl text-white font-semibold disabled:opacity-50" style={{ background: '#7c3aed' }}>
              Call next patient
            </button>
          </div>
        </header>
        {error && <p role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-700">{error}</p>}
        {actionError && <p role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-700">{actionError}</p>}
        {doctorBreakUntil && (
          <section className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <p>Doctor is on a break until {displayTime(doctorBreakUntil)}</p>
            <button onClick={endBreak} className="mt-3 rounded-lg border border-amber-300 px-4 py-2 text-sm font-semibold">
              End break early
            </button>
          </section>
        )}
        {!doctorBreakUntil && !doctorHasConsultation && (
          <section className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-purple-100 bg-white p-4">
            <div>
              <label htmlFor="break-duration" className="mb-1 block text-sm font-semibold text-gray-700">Break duration</label>
              <select id="break-duration" value={breakDuration} onChange={(event) => setBreakDuration(event.target.value)} className="rounded-lg border border-purple-100 px-3 py-2">
                {[5, 10, 15, 30, 45, 60].map((minutes) => (
                  <option key={minutes} value={minutes}>{minutes} minutes</option>
                ))}
                <option value="custom">Custom</option>
              </select>
            </div>
            {breakDuration === 'custom' && (
              <div>
                <label htmlFor="custom-break-duration" className="mb-1 block text-sm font-semibold text-gray-700">Custom minutes</label>
                <input id="custom-break-duration" type="number" min="1" max="180" step="1" value={customDuration} onChange={(event) => setCustomDuration(event.target.value)} className="w-28 rounded-lg border border-purple-100 px-3 py-2" />
              </div>
            )}
            <button onClick={handleStartBreak} className="rounded-lg px-4 py-2 font-semibold text-white" style={{ background: '#7c3aed' }}>
              Start break
            </button>
          </section>
        )}
        {clinicBreakUntil && !doctorBreakUntil && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-amber-900">
            Doctor is on a break until {displayTime(clinicBreakUntil)}
          </p>
        )}
        {loading ? <p>Loading queue…</p> : (
          <section className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
            <div className="bg-white rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #ede9fb' }}>
              <h2 className="font-semibold text-gray-600">Currently in consultation</h2>
              {currentPatient ? (
                <div className="mt-5">
                  <p className="text-5xl font-bold" style={{ color: '#7c3aed' }}>{currentPatient.token}</p>
                  <p className="text-2xl font-semibold mt-3">{currentPatient.name}</p>
                  <p className="text-gray-500 mt-1">{currentPatient.phone}</p>
                  <p className="text-gray-500 mt-1">Estimated time remaining: ~{currentPatient.consultationRemainingMinutes} min</p>
                  <button
                    onClick={() => updateStatus(currentPatient._id, 'done')}
                    className="mt-6 px-5 py-3 rounded-xl text-white font-semibold"
                    style={{ background: '#15803d' }}
                  >
                    Mark consultation done
                  </button>
                </div>
              ) : <p className="mt-5 text-gray-500">No patient is currently in consultation.</p>}
            </div>
            <div className="bg-white rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #ede9fb' }}>
              <h2 className="font-semibold text-gray-900 mb-4">Waiting ({waiting.length})</h2>
              {waiting.length ? waiting.map((patient) => (
                <div key={patient._id} className="py-3 border-t border-gray-100">
                  <p className="font-semibold">{patient.token} · {patient.name}</p>
                  <p className="text-sm text-gray-500">{patient.phone}</p>
                  <p className="text-sm text-gray-500">Estimated wait: ~{patient.estimatedWaitMinutes} min</p>
                </div>
              )) : <p className="text-gray-500">No one is waiting.</p>}
              <p className="text-xs text-gray-500 mt-3">Estimate uses the clinic average consultation time and may vary.</p>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

export default Doctor
