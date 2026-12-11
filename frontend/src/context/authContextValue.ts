import { createContext } from 'react'
import type { LoginRequest, RegisterRequest, Role, User } from '../types/api'

export interface AuthContextValue {
  user: User | null
  /** True while the stored token is being checked after a page load. */
  loading: boolean
  /** Set when the session ended because the token expired or was rejected. */
  sessionExpired: boolean
  login: (data: LoginRequest) => Promise<User>
  register: (data: RegisterRequest) => Promise<User>
  logout: () => void
  hasRole: (...roles: Role[]) => boolean
  clearSessionExpired: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
