import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../api/client'
import { driver, fakeToken, jsonResponse, mockFetch, renderWithProviders } from '../test/helpers'
import type { ParkingSpace, Reservation, ReservationQuote } from '../types/api'
import { ReservationForm } from './ReservationForm'

afterEach(() => vi.unstubAllGlobals())

const space: ParkingSpace = {
  id: 5,
  ownerId: 'someone-else',
  ownerName: 'Олга С.',
  title: 'Гараж',
  description: null,
  address: 'София',
  latitude: 42.69,
  longitude: 23.32,
  hourlyPrice: 4,
  isActive: true,
  createdAt: '2027-01-01T00:00:00Z',
}

const quote = (over: Partial<ReservationQuote> = {}): ReservationQuote => ({
  parkingSpaceId: 5,
  available: true,
  reason: null,
  message: null,
  startTime: '2030-01-15T08:00:00Z',
  endTime: '2030-01-15T10:30:00Z',
  durationMinutes: 150,
  hourlyPrice: 4,
  totalPrice: 10,
  ...over,
})

const reservation: Reservation = {
  id: 77,
  parkingSpaceId: 5,
  parkingSpaceTitle: 'Гараж',
  parkingSpaceAddress: 'София',
  driverName: 'Ива П.',
  startTime: '2030-01-15T08:00:00Z',
  endTime: '2030-01-15T10:30:00Z',
  totalPrice: 10,
  status: 'Confirmed',
  createdAt: '2027-01-01T00:00:00Z',
  cancelledAt: null,
}

function fillPeriod() {
  fireEvent.change(screen.getByLabelText('Начало'), { target: { value: '2030-01-15T10:00' } })
  fireEvent.change(screen.getByLabelText('Край'), { target: { value: '2030-01-15T12:30' } })
}

const clickQuote = () => fireEvent.click(screen.getByRole('button', { name: 'Провери наличност и цена' }))

function signIn() {
  setToken(fakeToken(3600))
}

describe('ReservationForm', () => {
  it('sends the period as UTC (Sofia is UTC+2 in January) and shows the price calculated by the server', async () => {
    const fetchMock = mockFetch(() => jsonResponse(quote()))
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    fillPeriod()
    clickQuote()

    expect(await screen.findByText('Паркомястото е свободно за избрания период.')).toBeInTheDocument()
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body).toEqual({ parkingSpaceId: 5, startTime: '2030-01-15T08:00:00.000Z', endTime: '2030-01-15T10:30:00.000Z' })
    // The total shown is the backend's number, not something computed in the browser.
    expect(screen.getAllByText(/10,00/).length).toBeGreaterThan(0)
  })

  it('shows a Bulgarian explanation when the period is not available', async () => {
    mockFetch(() => jsonResponse(quote({ available: false, reason: 'Overlap', totalPrice: 10 })))
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    fillPeriod()
    clickQuote()

    expect(await screen.findByText(/вече е резервирано за част от избрания период/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Потвърди резервацията' })).not.toBeInTheDocument()
  })

  it('validates locally before calling the API', () => {
    const fetchMock = mockFetch(() => jsonResponse(quote()))
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    fireEvent.change(screen.getByLabelText('Начало'), { target: { value: '2030-01-15T12:00' } })
    fireEvent.change(screen.getByLabelText('Край'), { target: { value: '2030-01-15T10:00' } })
    clickQuote()

    expect(screen.getByText('Краят трябва да е след началото.')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('invalidates the quote as soon as the period changes', async () => {
    signIn()
    mockFetch((path) => (path === '/api/auth/me' ? jsonResponse(driver) : jsonResponse(quote())))
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    fillPeriod()
    clickQuote()
    expect(await screen.findByRole('button', { name: 'Потвърди резервацията' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Край'), { target: { value: '2030-01-15T13:00' } })

    expect(screen.queryByRole('button', { name: 'Потвърди резервацията' })).not.toBeInTheDocument()
    expect(screen.queryByText('Паркомястото е свободно за избрания период.')).not.toBeInTheDocument()
  })

  it('guides a visitor who is not signed in to the login page instead of confirming', async () => {
    mockFetch(() => jsonResponse(quote()))
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    fillPeriod()
    clickQuote()

    const link = await screen.findByRole('link', { name: /Влезте, за да резервирате/ })
    expect(link).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('button', { name: 'Потвърди резервацията' })).not.toBeInTheDocument()
  })

  it('creates the reservation once even if the confirm button is clicked twice, and shows the server price', async () => {
    signIn()
    let createCalls = 0
    mockFetch((path, method) => {
      if (path === '/api/auth/me') return jsonResponse(driver)
      if (path === '/api/reservations/quote') return jsonResponse(quote())
      if (path === '/api/reservations' && method === 'POST') {
        createCalls++
        return jsonResponse({ ...reservation, totalPrice: 10 }, 201)
      }
      return jsonResponse({}, 404)
    })
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    fillPeriod()
    clickQuote()
    const confirm = await screen.findByRole('button', { name: 'Потвърди резервацията' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)

    expect(await screen.findByText('Резервацията е потвърдена!')).toBeInTheDocument()
    expect(createCalls).toBe(1)
    expect(screen.getByRole('link', { name: 'Към моите резервации' })).toHaveAttribute('href', '/reservations')
  })

  it('handles a conflict at confirmation time: clear message, old quote dropped, user can pick another period', async () => {
    signIn()
    mockFetch((path, method) => {
      if (path === '/api/auth/me') return jsonResponse(driver)
      if (path === '/api/reservations/quote') return jsonResponse(quote())
      if (path === '/api/reservations' && method === 'POST') {
        return jsonResponse({ error: 'The parking space is already reserved', code: 'Overlap' }, 409)
      }
      return jsonResponse({}, 404)
    })
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    fillPeriod()
    clickQuote()
    fireEvent.click(await screen.findByRole('button', { name: 'Потвърди резервацията' }))

    expect(await screen.findByText(/Моля, изберете друго време/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Потвърди резервацията' })).not.toBeInTheDocument())
    expect(screen.getByLabelText('Начало')).toBeEnabled() // the user can choose a different period
  })

  it('blocks reserving your own space', async () => {
    signIn()
    mockFetch(() => jsonResponse({ ...driver, id: 'someone-else' }))
    renderWithProviders(<ReservationForm space={space} hasAvailability />)

    expect(await screen.findByText(/Това е вашето паркомясто/)).toBeInTheDocument()
    expect(screen.getByLabelText('Начало')).toBeDisabled()
  })

  it('explains when the owner has not configured availability yet', () => {
    mockFetch(() => jsonResponse({}))
    renderWithProviders(<ReservationForm space={space} hasAvailability={false} />)

    expect(screen.getByText(/не е задал часове/)).toBeInTheDocument()
    expect(screen.getByLabelText('Начало')).toBeDisabled()
  })
})
