import { screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../api/client'
import { LoginPage } from '../pages/LoginPage'
import { driver, fakeToken, jsonResponse, mockFetch, owner, renderWithProviders } from '../test/helpers'
import { ProtectedRoute } from './ProtectedRoute'

function TestApp() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/reservations" element={<h1>Моите резервации</h1>} />
      </Route>
      <Route element={<ProtectedRoute roles={['Owner', 'Admin']} />}>
        <Route path="/owner" element={<h1>Табло на собственика</h1>} />
      </Route>
    </Routes>
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('ProtectedRoute', () => {
  it('sends visitors who are not signed in to the login page', async () => {
    mockFetch(() => jsonResponse({}, 500))

    renderWithProviders(<TestApp />, '/reservations')

    expect(await screen.findByRole('heading', { name: 'Вход' })).toBeInTheDocument()
    expect(screen.queryByText('Моите резервации')).not.toBeInTheDocument()
  })

  it('restores the session after a refresh using the stored token', async () => {
    setToken(fakeToken(3600))
    const fetchMock = mockFetch((path) => (path === '/api/auth/me' ? jsonResponse(driver) : jsonResponse({}, 404)))

    renderWithProviders(<TestApp />, '/reservations')

    expect(await screen.findByRole('heading', { name: 'Моите резервации' })).toBeInTheDocument()
    const init = fetchMock.mock.calls[0][1]
    const headers = (init?.headers ?? {}) as Record<string, string>
    expect(headers.Authorization).toMatch(/^Bearer /)
  })

  it('discards an expired token and explains why', async () => {
    setToken(fakeToken(-60))
    const fetchMock = mockFetch(() => jsonResponse({}, 500))

    renderWithProviders(<TestApp />, '/reservations')

    expect(await screen.findByText(/Сесията ви изтече/)).toBeInTheDocument()
    expect(localStorage.getItem('parkingshare.token')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled() // no pointless request with a dead token
  })

  it('ends the session when the API rejects the stored token', async () => {
    setToken(fakeToken(3600))
    mockFetch(() => jsonResponse({ error: 'x' }, 401))

    renderWithProviders(<TestApp />, '/reservations')

    expect(await screen.findByText(/Сесията ви изтече/)).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem('parkingshare.token')).toBeNull())
  })

  it('blocks a Driver from owner-only pages', async () => {
    setToken(fakeToken(3600))
    mockFetch(() => jsonResponse(driver))

    renderWithProviders(<TestApp />, '/owner')

    expect(await screen.findByText('Нямате достъп до тази страница')).toBeInTheDocument()
  })

  it('lets an Owner open owner pages', async () => {
    setToken(fakeToken(3600))
    mockFetch(() => jsonResponse(owner))

    renderWithProviders(<TestApp />, '/owner')

    expect(await screen.findByRole('heading', { name: 'Табло на собственика' })).toBeInTheDocument()
  })
})
