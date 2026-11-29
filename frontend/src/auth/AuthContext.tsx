import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AUTH_EXPIRED_EVENT, api, tokenStore } from '@/lib/api'
import type { AuthUser, Role } from '@/lib/types'

interface AuthState {
  user: AuthUser | null
  loading: boolean
  login: (username: string, password: string) => Promise<AuthUser>
  logout: () => void
  /** true when the user has one of the given roles */
  can: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(() => !!tokenStore.get())

  // Restore the session from a saved token
  useEffect(() => {
    if (!tokenStore.get()) return
    api
      .get<AuthUser>('/auth/me')
      .then((r) => setUser(r.data))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false))
  }, [])

  // Any API call that gets a 401 signs the user out
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const { data } = await api.post<{ accessToken: string; user: AuthUser }>('/auth/login', { username, password })
    tokenStore.set(data.accessToken)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(() => {
    // Send the token explicitly: the request interceptor runs after this function has already cleared it,
    // and a 401 from a token-less logout used to fire the "session expired" handler late — wiping the token
    // of whoever had signed in again in the meantime.
    const token = tokenStore.get()
    if (token) api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined)
    tokenStore.clear()
    setUser(null)
  }, [])

  const can = useCallback((...roles: Role[]) => !!user && roles.includes(user.role), [user])

  const value = useMemo(() => ({ user, loading, login, logout, can }), [user, loading, login, logout, can])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
