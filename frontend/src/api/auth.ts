import type { AuthResponse, LoginRequest, RegisterRequest, User } from '../types/api'
import { request } from './client'

export const authApi = {
  register: (data: RegisterRequest) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body: data, auth: false }),
  login: (data: LoginRequest) => request<AuthResponse>('/api/auth/login', { method: 'POST', body: data, auth: false }),
  me: () => request<User>('/api/auth/me'),
}
