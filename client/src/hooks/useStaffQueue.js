import { useCallback, useEffect, useState } from 'react'
import api from '../api'

export function useStaffQueue() {
  const [queue, setQueue] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/queue/staff')
      setQueue(data)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load the clinic queue.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const fetchQueue = () => {
      api.get('/queue/staff')
        .then(({ data }) => {
          if (active) {
            setQueue(data)
            setError('')
          }
        })
        .catch((requestError) => {
          if (active) {
            setError(requestError.response?.data?.message || 'Unable to load the clinic queue.')
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false)
          }
        })
    }
    fetchQueue()
    const timer = window.setInterval(fetchQueue, 5000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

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
      setActionError(requestError.response?.data?.message || 'Unable to call the next patient.')
      return false
    }
  }

  const addWalkIn = async (patient) => {
    const { data } = await api.post('/queue/walk-in', patient)
    await refresh()
    return data.queueEntry
  }

  return { queue, loading, error, actionError, refresh, updateStatus, callNext, addWalkIn }
}
