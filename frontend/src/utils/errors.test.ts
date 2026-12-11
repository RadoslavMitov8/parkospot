import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { parseDecimal } from './format'
import { translateError } from './errors'

describe('translateError', () => {
  const codes = [
    'Overlap',
    'OutsideAvailability',
    'SpaceInactive',
    'InPast',
    'InvalidPeriod',
    'InvalidDuration',
    'OwnSpace',
    'Busy',
    'AlreadyCancelled',
    'CannotCancel',
    'ExistingReservations',
    'AvailabilityOverlap',
  ]

  it.each(codes)('translates the backend code %s into Bulgarian', (code) => {
    const message = translateError(new ApiError(409, 'English server message', code))
    expect(message).toMatch(/[а-яА-Я]/)
    expect(message).not.toContain('English server message')
  })

  it('never exposes the raw server message', () => {
    const message = translateError(new ApiError(500, 'System.NullReferenceException at Foo.Bar'))
    expect(message).not.toContain('NullReference')
  })

  it('handles an unreachable server', () => {
    expect(translateError(new ApiError(0, 'Network error'))).toContain('връзка')
  })

  it('distinguishes wrong credentials from an expired session', () => {
    expect(translateError(new ApiError(401, 'x'), 'login')).toBe('Невалиден имейл или парола.')
    expect(translateError(new ApiError(401, 'x'))).toContain('изтекла')
  })

  it('explains a duplicate account on registration', () => {
    expect(translateError(new ApiError(409, 'x'), 'register')).toContain('имейл')
  })

  it.each([
    [400, 'не са валидни'],
    [403, 'права'],
    [404, 'не е намерен'],
    [500, 'Сървърът'],
  ])('maps status %i', (status, fragment) => {
    expect(translateError(new ApiError(status, 'x'))).toContain(fragment)
  })

  it('handles errors that are not ApiErrors', () => {
    expect(translateError(new Error('boom'))).toContain('неочаквана')
  })
})

describe('parseDecimal', () => {
  it('accepts a decimal comma or point', () => {
    expect(parseDecimal('2,50')).toBe(2.5)
    expect(parseDecimal(' 3.75 ')).toBe(3.75)
    expect(parseDecimal('-42.69')).toBe(-42.69)
  })

  it('rejects text', () => {
    expect(parseDecimal('')).toBeNaN()
    expect(parseDecimal('abc')).toBeNaN()
    expect(parseDecimal('1,2,3')).toBeNaN()
  })
})
