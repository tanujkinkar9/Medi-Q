import { useCallback, useEffect, useState } from 'react'
import api from '../api'

export function useStaffQueue() {
  const [queue, setQueue] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [doctorBreakUntil, setDoctorBreakUntil] = useState(null)
  const [clinicBreakUntil, setClinicBreakUntil] = useState(null)
  const [doctorHasConsultation, setDoctorHasConsultation] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/queue/staff')
      setQueue(data.queue)
      setDoctorBreakUntil(data.doctorBreakUntil)
      setClinicBreakUntil(data.clinicBreakUntil)
      setDoctorHasConsultation(data.doctorHasConsultation)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load the clinic queue.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    queueMicrotask(refresh)
    const timer = window.setInterval(refresh, 5000)
    return () => {
      window.clearInterval(timer)
    }
  }, [refresh])

  const updateStatus = async (id, status) => {
    setActionError('')
    try {
      await api.patch(`/queue/${id}/status`, { status })
      await refresh()
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Unable to update this queue entry.')
      return false
    }
  }

  const callNext = async () => {
    setActionError('')
    try {
      const { data } = await api.post('/queue/next')
      if (!data.queueEntry) {
        setActionError('There are no patients waiting.')
      }
      await refresh()
    } catch (requestError) {
      await refresh()
      setActionError(requestError.response?.data?.message || 'Unable to call the next patient.')
      return false
    }
  }

  const startBreak = async (durationMinutes) => {
    setActionError('')
    try {
      await api.post('/queue/break', { durationMinutes })
      await refresh()
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Unable to start your break.')
      return false
    }
  }

  const endBreak = async () => {
    setActionError('')
    try {
      await api.delete('/queue/break')
      await refresh()
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Unable to end your break.')
      return false
    }
  }

  const addWalkIn = async (patient) => {
    const { data } = await api.post('/queue/walk-in', patient)
    await refresh()
    return data.queueEntry
  }

  return {
    queue,
    loading,
    error,
    actionError,
    doctorBreakUntil,
    clinicBreakUntil,
    doctorHasConsultation,
    refresh,
    updateStatus,
    callNext,
    startBreak,
    endBreak,
    addWalkIn
  }
}
