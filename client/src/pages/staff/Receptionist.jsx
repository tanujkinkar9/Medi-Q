import { useState } from 'react'
import Sidebar from '../../components/Sidebar'
import { useStaffQueue } from '../../hooks/useStaffQueue'
import { isValidPhoneNumber } from '../../utils/validation'

function Receptionist() {
  const { queue, loading, error, actionError, clinicBreakUntil, updateStatus, addWalkIn } = useStaffQueue()
  const breakTime = clinicBreakUntil && new Date(clinicBreakUntil).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleAddWalkIn = async (event) => {
    event.preventDefault()
    setFormError('')
    setSuccess('')
    if (!isValidPhoneNumber(phone)) {
      setFormError('Phone number must be exactly 10 digits and start with 6-9.')
      return
    }
    setSubmitting(true)
    try {
      let entry
      try {
        entry = await addWalkIn({ name, phone })
      } catch (requestError) {
        if (!requestError.response?.data?.confirmationRequired ||
          !window.confirm('An active queue entry already exists for this phone number today. Add another walk-in token anyway?')) {
          throw requestError
        }
        entry = await addWalkIn({ name, phone, confirmDuplicate: true })
      }
      setName('')
      setPhone('')
      setSuccess(`Added ${entry.token} to the queue.`)
    } catch (requestError) {
      setFormError(requestError.response?.data?.message || 'Unable to add this patient.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row" style={{ background: '#faf9ff' }}>
      <Sidebar activeLink="Reception Queue" />
      <main className="min-w-0 flex-1 p-5 sm:p-6 lg:p-10">
        <header className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Reception dashboard</h1>
              <p className="text-gray-500 mt-1">Manage today’s queue and register walk-in patients. Queue refreshes every five seconds.</p>
            </div>
            <a href="#register-walk-in" className="px-5 py-3 rounded-xl text-white font-semibold" style={{ background: '#7c3aed' }}>
              Register walk-in
            </a>
          </div>
        </header>
        {error && <p role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-700">{error}</p>}
        {actionError && <p role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-700">{actionError}</p>}
        {clinicBreakUntil && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-amber-900">
            Doctor is on a break until {breakTime}
          </p>
        )}
        <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
          <section className="bg-white rounded-2xl overflow-hidden shadow-sm" style={{ border: '1px solid #ede9fb' }}>
            <div className="p-5 flex justify-between">
              <h2 className="font-semibold text-gray-900">Active patients</h2>
              <span className="text-sm text-gray-500">{queue.length} patients</span>
            </div>
            {loading ? <p className="p-5">Loading queue…</p> : queue.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-purple-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-5 py-3">Token</th>
                      <th className="px-5 py-3">Patient</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Est. wait</th>
                      <th className="px-5 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queue.map((patient) => (
                      <tr key={patient._id} className="border-t border-gray-100">
                        <td className="px-5 py-4 font-semibold" style={{ color: '#7c3aed' }}>{patient.token}</td>
                        <td className="px-5 py-4">
                          <p className="font-medium">{patient.name}</p>
                          <p className="text-sm text-gray-500">{patient.phone}</p>
                        </td>
                        <td className="px-5 py-4 capitalize">
                          {patient.status === 'in-consultation'
                            ? `In consultation · ~${patient.consultationRemainingMinutes} min remaining`
                            : patient.status}
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-600">
                          {patient.status === 'in-consultation' ? 'In consultation' : `~${patient.estimatedWaitMinutes} min`}
                        </td>
                        <td className="px-5 py-4">
                          {patient.status === 'waiting' ? (
                            <button
                              onClick={() => {
                                if (window.confirm(`Cancel ${patient.token} and remove them from today's queue?`)) {
                                  updateStatus(patient._id, 'cancelled')
                                }
                              }}
                              className="px-3 py-2 rounded-lg text-sm text-red-700 border border-red-200 hover:bg-red-50"
                              aria-label={`Cancel queue token ${patient.token}`}
                            >
                              Cancel token
                            </button>
                          ) : <span className="text-sm text-gray-500">Doctor is consulting</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="p-5 text-gray-500">The queue is empty.</p>}
            <p className="px-5 pb-4 text-xs text-gray-500">Wait estimates use the clinic average consultation time and may vary.</p>
          </section>
          <form id="register-walk-in" onSubmit={handleAddWalkIn} className="bg-white rounded-2xl p-6 shadow-sm h-fit scroll-mt-6" style={{ border: '1px solid #ede9fb' }}>
            <h2 className="font-semibold text-gray-900 mb-2">Register walk-in patient</h2>
            <p className="text-sm text-gray-500 mb-4">Add a patient who is at the clinic. Medi-Q will create their queue token.</p>
            <label htmlFor="patient-name" className="block text-sm font-medium mb-1">Full name</label>
            <input id="patient-name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
            <label htmlFor="patient-phone" className="block text-sm font-medium mb-1">Phone number</label>
            <input id="patient-phone" type="tel" inputMode="numeric" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="9876543210" className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
            {formError && <p role="alert" className="text-sm text-red-700 mb-3">{formError}</p>}
            {success && <p role="status" className="text-sm text-green-700 mb-3">{success}</p>}
            <button type="submit" disabled={submitting} className="w-full p-3 rounded-lg text-white font-semibold disabled:opacity-60" style={{ background: '#7c3aed' }}>
              {submitting ? 'Adding…' : 'Add to queue'}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}

export default Receptionist
