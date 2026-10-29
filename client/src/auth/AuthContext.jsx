import { useEffect, useMemo, useState } from 'react'
import api from '../api'
import AuthContext from './context'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    api.get('/auth/me')
      .then(({ data }) => setUser(data.user))
      .catch((error) => {
        if (error.response?.status !== 401) {
          console.error('Unable to restore session', error)
          setAuthError('Unable to verify your sign-in. Check your connection and try again.')
        }
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const value = useMemo(() => ({
    user,
    loading,
    authError,
    async login(credentials) {
      const { data } = await api.post('/auth/login', credentials)
      setUser(data.user)
      setAuthError('')
      return data.user
    },
    async logout() {
      await api.post('/auth/logout')
      setUser(null)
    }
  }), [user, loading, authError])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
