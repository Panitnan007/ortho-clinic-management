import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AUTH_EXPIRED_EVENT, api } from '@/lib/api'
import type { AuthUser, Role } from '@/lib/types'

interface AuthState {
  user: AuthUser | null
  loading: boolean
  login: (username: string, password: string) => Promise<AuthUser>
  /** After another route has already set the session cookie (portal activation) */
  signedIn: (user: AuthUser) => void
  logout: () => void
  /** true when the user has one of the given roles */
  can: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  // Restore the session: the httpOnly cookie isn't visible to scripts, so ask the API who we are
  useEffect(() => {
    api
      .get<AuthUser>('/auth/me')
      .then((r) => setUser(r.data))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  // Any API call that gets a 401 signs the user out
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    // The response also sets the session cookie; the token in the body is for API clients and is ignored here
    const { data } = await api.post<{ user: AuthUser }>('/auth/login', { username, password })
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(() => {
    // The API clears the cookie. Wait for it before showing the login page, so a late "clear cookie"
    // response can never wipe the session of whoever signs in next. (A 401 here is ignored, see lib/api.ts.)
    api
      .post('/auth/logout')
      .catch(() => undefined)
      .finally(() => setUser(null))
  }, [])

  const signedIn = useCallback((u: AuthUser) => setUser(u), [])

  const can = useCallback((...roles: Role[]) => !!user && roles.includes(user.role), [user])

  const value = useMemo(() => ({ user, loading, login, signedIn, logout, can }), [user, loading, login, signedIn, logout, can])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
