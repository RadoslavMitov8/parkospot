import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { driver, fakeToken, jsonResponse, mockFetch, renderWithProviders } from '../test/helpers'
import { LoginPage } from './LoginPage'
import { RegisterPage } from './RegisterPage'

afterEach(() => vi.unstubAllGlobals())

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('LoginPage', () => {
  it('shows Bulgarian validation messages and does not call the API for empty input', () => {
    const fetchMock = mockFetch(() => jsonResponse({}))
    renderWithProviders(<LoginPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Вход' }))

    expect(screen.getByText('Имейлът е задължителен.')).toBeInTheDocument()
    expect(screen.getByText('Паролата е задължителна.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('translates a rejected login without exposing server text', async () => {
    mockFetch(() => jsonResponse({ error: 'Invalid email or password.' }, 401))
    renderWithProviders(<LoginPage />)

    type('Имейл', 'someone@test.com')
    type('Парола', 'WrongPass1')
    fireEvent.click(screen.getByRole('button', { name: 'Вход' }))

    expect(await screen.findByText('Невалиден имейл или парола.')).toBeInTheDocument()
    expect(localStorage.getItem('parkingshare.token')).toBeNull()
  })

  it('stores the token and signs in with correct credentials, sending the password only to the API', async () => {
    const token = fakeToken(3600)
    const fetchMock = mockFetch(() =>
      jsonResponse({ token, expiresAtUtc: new Date().toISOString(), user: driver }),
    )
    renderWithProviders(<LoginPage />)

    type('Имейл', 'd@test.com')
    type('Парола', 'Passw0rd123')
    fireEvent.click(screen.getByRole('button', { name: 'Вход' }))

    await waitFor(() => expect(localStorage.getItem('parkingshare.token')).toBe(token))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // The password is never persisted anywhere in the browser.
    expect(JSON.stringify({ ...localStorage })).not.toContain('Passw0rd123')
  })

  it('prevents double submission while a request is running', async () => {
    let release: (r: Response) => void = () => {}
    const fetchMock = mockFetch(() => new Promise<Response>((resolve) => (release = resolve)))
    renderWithProviders(<LoginPage />)

    type('Имейл', 'd@test.com')
    type('Парола', 'Passw0rd123')
    const button = screen.getByRole('button', { name: 'Вход' })
    fireEvent.click(button)
    fireEvent.click(button)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    release(jsonResponse({ error: 'x' }, 401))
    await screen.findByText('Невалиден имейл или парола.')
  })
})

describe('RegisterPage', () => {
  it('offers Driver and Owner but never Admin, and explains the difference', () => {
    mockFetch(() => jsonResponse({}))
    renderWithProviders(<RegisterPage />)

    expect(screen.getByRole('radio', { name: /Шофьор/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Собственик/ })).toBeInTheDocument()
    expect(screen.queryByText(/админ/i)).not.toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    expect(screen.getByText(/Имам паркомясто и искам да го отдавам/)).toBeInTheDocument()
  })

  it.each([
    ['short1A', 'Паролата трябва да е поне 8 символа.'],
    ['alllowercase1', 'Паролата трябва да съдържа главна латинска буква.'],
    ['ALLUPPERCASE1', 'Паролата трябва да съдържа малка латинска буква.'],
    ['NoDigitsHere', 'Паролата трябва да съдържа цифра.'],
  ])('rejects the weak password %s using the backend rules', (password, message) => {
    const fetchMock = mockFetch(() => jsonResponse({}))
    renderWithProviders(<RegisterPage />)

    type('Име', 'Ива')
    type('Фамилия', 'Петрова')
    type('Имейл', 'iva@test.com')
    type('Парола', password)
    fireEvent.click(screen.getByRole('button', { name: 'Създай акаунт' }))

    expect(screen.getByText(message)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports a duplicate email in Bulgarian', async () => {
    mockFetch(() => jsonResponse({ error: 'An account with this email already exists.' }, 409))
    renderWithProviders(<RegisterPage />)

    type('Име', 'Ива')
    type('Фамилия', 'Петрова')
    type('Имейл', 'iva@test.com')
    type('Парола', 'Passw0rd123')
    fireEvent.click(screen.getByRole('button', { name: 'Създай акаунт' }))

    expect(await screen.findByText('Вече съществува акаунт с този имейл.')).toBeInTheDocument()
  })

  it('sends the chosen role to the API', async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      void init
      return jsonResponse({ error: 'x' }, 409)
    })
    vi.stubGlobal('fetch', fetchMock)
    renderWithProviders(<RegisterPage />)

    fireEvent.click(screen.getByRole('radio', { name: /Собственик/ }))
    type('Име', 'Олга')
    type('Фамилия', 'Стоянова')
    type('Имейл', 'olga@test.com')
    type('Парола', 'Passw0rd123')
    fireEvent.click(screen.getByRole('button', { name: 'Създай акаунт' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body).toMatchObject({ role: 'Owner', email: 'olga@test.com' })
  })
})
