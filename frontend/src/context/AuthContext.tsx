import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { authApi } from '../api/auth'
import { clearToken, getToken, setToken, setUnauthorizedHandler } from '../api/client'
import type { AuthResponse, User } from '../types/api'
import { getTokenExpiryMs, isTokenExpired } from '../utils/jwt'
import { AuthContext } from './authContextValue'
import type { AuthContextValue } from './authContextValue'

/** Keeps the signed-in user in React state and the JWT in localStorage (see api/client.ts for the trade-offs). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  // A token found at startup must be checked with the API before we know who the user is.
  const [loading, setLoading] = useState(() => {
    const token = getToken()
    return token !== null && !isTokenExpired(token)
  })
  // A token that is already expired at startup means the previous session ended.
  const [sessionExpired, setSessionExpired] = useState(() => {
    const token = getToken()
    return token !== null && isTokenExpired(token)
  })

  const endSession = useCallback((expired: boolean) => {
    clearToken()
    setUser(null)
    if (expired) setSessionExpired(true)
  }, [])

  // Session restoration after a page refresh: ask the API who the stored token belongs to.
  useEffect(() => {
    const token = getToken()
    if (!token) return
    if (isTokenExpired(token)) {
      clearToken()
      return
    }
    let cancelled = false
    authApi
      .me()
      .then((me) => !cancelled && setUser(me))
      .catch(() => !cancelled && endSession(true))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [endSession])

  // Any protected request that comes back 401 means the token is no longer valid.
  useEffect(() => {
    setUnauthorizedHandler(() => endSession(true))
    return () => setUnauthorizedHandler(null)
  }, [endSession])

  // Sign the user out automatically at the moment the token expires.
  useEffect(() => {
    if (!user) return
    const token = getToken()
    const expiry = token ? getTokenExpiryMs(token) : null
    if (expiry === null) return
    const delay = Math.min(expiry - Date.now(), 2_147_000_000) // setTimeout limit
    const timer = setTimeout(() => endSession(true), Math.max(delay, 0))
    return () => clearTimeout(timer)
  }, [user, endSession])

  const startSession = useCallback((response: AuthResponse) => {
    setToken(response.token)
    setSessionExpired(false)
    setUser(response.user)
    return response.user
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      sessionExpired,
      login: async (data) => startSession(await authApi.login(data)),
      register: async (data) => startSession(await authApi.register(data)),
      logout: () => endSession(false),
      hasRole: (...roles) => !!user && roles.some((r) => user.roles.includes(r)),
      clearSessionExpired: () => setSessionExpired(false),
    }),
    [user, loading, sessionExpired, startSession, endSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
