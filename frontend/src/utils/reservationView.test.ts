import { describe, expect, it } from 'vitest'
import type { Reservation } from '../types/api'
import { canCancel, groupOf, isInProgress, statusLabel } from './reservationView'

const NOW = new Date('2027-01-20T12:00:00Z')

const make = (over: Partial<Reservation>): Reservation => ({
  id: 1,
  parkingSpaceId: 1,
  parkingSpaceTitle: 'Гараж',
  parkingSpaceAddress: 'София',
  driverName: 'Ива П.',
  startTime: '2027-01-21T10:00:00Z',
  endTime: '2027-01-21T12:00:00Z',
  totalPrice: 8,
  status: 'Confirmed',
  createdAt: '2027-01-01T00:00:00Z',
  cancelledAt: null,
  ...over,
})

describe('groupOf', () => {
  it('puts future confirmed reservations in "upcoming"', () => {
    expect(groupOf(make({}), NOW)).toBe('upcoming')
  })

  it('derives "past" from the end time even though the backend status stays Confirmed', () => {
    const past = make({ startTime: '2027-01-19T10:00:00Z', endTime: '2027-01-19T12:00:00Z', status: 'Confirmed' })
    expect(groupOf(past, NOW)).toBe('past')
    expect(statusLabel(past.status)).toBe('Потвърдена') // never relabelled as "Completed"
  })

  it('keeps cancelled reservations separate, whatever their time', () => {
    expect(groupOf(make({ status: 'Cancelled' }), NOW)).toBe('cancelled')
    expect(
      groupOf(make({ status: 'Cancelled', startTime: '2027-01-01T10:00:00Z', endTime: '2027-01-01T12:00:00Z' }), NOW),
    ).toBe('cancelled')
  })

  it('treats a running reservation as upcoming (not yet past)', () => {
    const running = make({ startTime: '2027-01-20T11:00:00Z', endTime: '2027-01-20T13:00:00Z' })
    expect(groupOf(running, NOW)).toBe('upcoming')
    expect(isInProgress(running, NOW)).toBe(true)
  })
})

describe('canCancel', () => {
  it('allows cancelling only reservations that have not started and are active', () => {
    expect(canCancel(make({}), NOW)).toBe(true)
    expect(canCancel(make({ startTime: '2027-01-20T11:00:00Z', endTime: '2027-01-20T13:00:00Z' }), NOW)).toBe(false)
    expect(canCancel(make({ status: 'Cancelled' }), NOW)).toBe(false)
  })
})

describe('statusLabel', () => {
  it('translates every status', () => {
    expect(statusLabel('Pending')).toBe('Чакаща')
    expect(statusLabel('Confirmed')).toBe('Потвърдена')
    expect(statusLabel('Cancelled')).toBe('Отказана')
    expect(statusLabel('Completed')).toBe('Завършена')
  })
})
