import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthProvider } from '../context/AuthContext'
import type { User } from '../types/api'

/** A JWT-shaped string with the given expiry. Only the payload matters to the frontend. */
export function fakeToken(expiresInSeconds: number): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expiresInSeconds }))
  return `header.${payload}.signature`
}

export const driver: User = { id: 'u1', email: 'd@test.com', firstName: 'Ива', lastName: 'Петрова', roles: ['Driver'] }
export const owner: User = { id: 'u2', email: 'o@test.com', firstName: 'Олга', lastName: 'Стоянова', roles: ['Owner'] }

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** Replaces fetch with a mock; `handler` receives the URL path and method and returns a Response. */
export function mockFetch(handler: (path: string, method: string) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    return handler(url.pathname, init?.method ?? 'GET')
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

export function renderWithProviders(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  )
}
