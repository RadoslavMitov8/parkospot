import { describe, expect, it } from 'vitest'
import { parseBookingPeriod } from './reservationPeriod'

const NOW = new Date('2027-01-10T08:00:00Z')

describe('parseBookingPeriod', () => {
  it('converts Sofia local times to UTC ISO strings with Z', () => {
    const result = parseBookingPeriod('2027-01-20T10:00', '2027-01-20T12:30', NOW)
    expect(result).toEqual({
      ok: true,
      startIso: '2027-01-20T08:00:00.000Z',
      endIso: '2027-01-20T10:30:00.000Z',
      minutes: 150,
    })
  })

  it('uses summer time offset in July', () => {
    const result = parseBookingPeriod('2027-07-20T10:00', '2027-07-20T11:00', NOW)
    expect(result).toMatchObject({ ok: true, startIso: '2027-07-20T07:00:00.000Z' })
  })

  it('asks for both values', () => {
    expect(parseBookingPeriod('', '2027-01-20T10:00', NOW)).toMatchObject({ ok: false })
  })

  it('rejects an end that is not after the start', () => {
    expect(parseBookingPeriod('2027-01-20T12:00', '2027-01-20T10:00', NOW)).toEqual({
      ok: false,
      message: 'Краят трябва да е след началото.',
    })
    expect(parseBookingPeriod('2027-01-20T12:00', '2027-01-20T12:00', NOW)).toMatchObject({ ok: false })
  })

  it('rejects a start in the past', () => {
    expect(parseBookingPeriod('2027-01-09T10:00', '2027-01-09T12:00', NOW)).toEqual({
      ok: false,
      message: 'Началото трябва да е в бъдещето.',
    })
  })

  it('enforces the 30 minute minimum and 7 day maximum', () => {
    expect(parseBookingPeriod('2027-01-20T10:00', '2027-01-20T10:15', NOW)).toMatchObject({
      ok: false,
      message: expect.stringContaining('30 минути'),
    })
    expect(parseBookingPeriod('2027-01-20T10:00', '2027-01-20T10:30', NOW)).toMatchObject({ ok: true })
    expect(parseBookingPeriod('2027-01-20T10:00', '2027-01-27T10:00', NOW)).toMatchObject({ ok: true })
    expect(parseBookingPeriod('2027-01-20T10:00', '2027-01-27T10:01', NOW)).toMatchObject({
      ok: false,
      message: expect.stringContaining('7 дни'),
    })
  })

  it('explains a time skipped by the spring clock change', () => {
    const result = parseBookingPeriod('2027-03-28T03:30', '2027-03-28T05:00', NOW)
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('не съществува') })
  })

  it('explains an ambiguous time during the autumn clock change', () => {
    const result = parseBookingPeriod('2027-10-31T03:30', '2027-10-31T06:00', NOW)
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('повтаря') })
  })

  it('computes the true duration across the spring clock change', () => {
    // 02:00 -> 05:00 local on 28 March 2027 is only 2 real hours.
    const result = parseBookingPeriod('2027-03-28T02:00', '2027-03-28T05:00', NOW)
    expect(result).toMatchObject({ ok: true, minutes: 120 })
  })
})
