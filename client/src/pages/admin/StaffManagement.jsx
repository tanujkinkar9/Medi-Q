import { useCallback, useEffect, useState } from 'react'
import Sidebar from '../../components/Sidebar'
import api from '../../api'

function StaffManagement() {
  const [staff, setStaff] = useState([])
  const [invitations, setInvitations] = useState([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('doctor')
  const [inviteUrl, setInviteUrl] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [updatingStaffId, setUpdatingStaffId] = useState('')
  const [revokingInvitationId, setRevokingInvitationId] = useState('')

  const loadStaff = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/staff')
      setStaff(data.staff)
      setInvitations(data.invitations)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load staff.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    api.get('/admin/staff')
      .then(({ data }) => {
        if (active) {
          setStaff(data.staff)
          setInvitations(data.invitations)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load staff.')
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

  const handleInvite = async (event) => {
    event.preventDefault()
    setError('')
    setInviteUrl('')
    setSubmitting(true)
    try {
      const { data } = await api.post('/admin/staff', { email, role })
      setInviteUrl(data.invitation.url)
      setEmail('')
      await loadStaff()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to create staff invitation.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleStaff = async (member) => {
    const active = !member.active
    if (!active && !window.confirm(`Deactivate ${member.name}? They will lose access to this clinic.`)) {
      return
    }

    setError('')
    setUpdatingStaffId(member._id)
    try {
      await api.patch(`/admin/staff/${encodeURIComponent(member._id)}/active`, { active })
      await loadStaff()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update this staff account.')
    } finally {
      setUpdatingStaffId('')
    }
  }

  const handleRevokeInvitation = async (invitation) => {
    if (!window.confirm(`Revoke the invitation for ${invitation.email}? Its link will stop working.`)) {
      return
    }

    setError('')
    setRevokingInvitationId(invitation._id)
    try {
      await api.delete(`/admin/staff/invitations/${encodeURIComponent(invitation._id)}`)
      await loadStaff()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to revoke this invitation.')
    } finally {
      setRevokingInvitationId('')
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row" style={{ background: '#faf9ff' }}>
      <Sidebar activeLink="Staff Management" />
      <main className="min-w-0 flex-1 p-5 sm:p-6 lg:p-10">
        <h1 className="text-3xl font-bold text-gray-900">Staff management</h1>
        <p className="text-gray-500 mt-1 mb-7">Invite clinic staff. Each link expires after 48 hours and can be used once.</p>
        {error && <p role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-700">{error}</p>}
        {inviteUrl && (
          <section className="p-5 mb-6 rounded-xl bg-green-50 border border-green-200">
            <h2 className="font-semibold text-green-900">Invitation created. Share this link securely.</h2>
            <p className="text-sm text-green-800 mt-1">Email delivery is not configured. This link is shown only once.</p>
            <input readOnly value={inviteUrl} aria-label="One-time staff invitation link" className="w-full mt-3 p-3 rounded-lg bg-white border border-green-200" onFocus={(event) => event.target.select()} />
          </section>
        )}
        <div className="grid gap-6 xl:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
          <form onSubmit={handleInvite} className="bg-white rounded-2xl p-6 h-fit" style={{ border: '1px solid #ede9fb' }}>
            <h2 className="font-semibold text-gray-900 mb-4">Invite staff member</h2>
            <label htmlFor="staff-email" className="block text-sm font-medium mb-1">Email address</label>
            <input id="staff-email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="w-full p-3 rounded-lg mb-4 border border-purple-100" />
            <label htmlFor="staff-role" className="block text-sm font-medium mb-1">Role</label>
            <select id="staff-role" value={role} onChange={(event) => setRole(event.target.value)} className="w-full p-3 rounded-lg mb-5 border border-purple-100">
              <option value="doctor">Doctor</option>
              <option value="receptionist">Receptionist</option>
            </select>
            <button type="submit" disabled={submitting} className="w-full py-3 rounded-lg text-white font-semibold disabled:opacity-60" style={{ background: '#7c3aed' }}>
              {submitting ? 'Creating…' : 'Create staff invitation'}
            </button>
          </form>
          <div className="grid gap-6">
            <section className="bg-white rounded-2xl overflow-hidden" style={{ border: '1px solid #ede9fb' }}>
              <h2 className="font-semibold p-5">Staff accounts</h2>
              {loading ? <p className="p-5 text-gray-500">Loading…</p> : staff.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-purple-50 text-xs uppercase text-gray-500">
                      <tr><th className="px-5 py-3">Name</th><th className="px-5 py-3">Email</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Access</th></tr>
                    </thead>
                    <tbody>
                      {staff.map((member) => (
                        <tr key={member._id} className="border-t border-gray-100">
                          <td className="px-5 py-4 font-medium">{member.name}</td>
                          <td className="px-5 py-4">{member.email}</td>
                          <td className="px-5 py-4 capitalize">{member.role.replace('-', ' ')}</td>
                          <td className="px-5 py-4">{member.active ? 'Active' : 'Disabled'}</td>
                          <td className="px-5 py-4">
                            {['doctor', 'receptionist'].includes(member.role) && (
                              <button
                                type="button"
                                disabled={updatingStaffId === member._id}
                                onClick={() => handleToggleStaff(member)}
                                className={`text-sm font-semibold disabled:opacity-50 ${member.active ? 'text-red-700' : 'text-green-700'}`}
                              >
                                {updatingStaffId === member._id
                                  ? 'Saving…'
                                  : member.active ? 'Deactivate' : 'Reactivate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="p-5 text-gray-500">No staff accounts yet.</p>}
            </section>
            <section className="bg-white rounded-2xl overflow-hidden" style={{ border: '1px solid #ede9fb' }}>
              <h2 className="font-semibold p-5">Open invitations</h2>
              {invitations.length ? (
                <ul className="divide-y divide-gray-100">
                  {invitations.map((invite) => (
                    <li key={invite._id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                      <span>{invite.email} · {invite.role}</span>
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-gray-500">Expires {new Date(invite.expiresAt).toLocaleString()}</span>
                        <button
                          type="button"
                          disabled={revokingInvitationId === invite._id}
                          onClick={() => handleRevokeInvitation(invite)}
                          className="text-sm font-semibold text-red-700 disabled:opacity-50"
                        >
                          {revokingInvitationId === invite._id ? 'Revoking…' : 'Revoke'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="p-5 text-gray-500">No pending invitations.</p>}
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}

export default StaffManagement
