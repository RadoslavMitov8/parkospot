import { afterEach, describe, expect, it } from 'vitest'
import { formatDuration, formatSofiaDateTime, nowSofiaLocal, sofiaLocalToUtc, sofiaOffsetMinutes } from './dateTime'

const originalTz = process.env.TZ
afterEach(() => {
  process.env.TZ = originalTz
})

describe('sofiaLocalToUtc', () => {
  it('uses UTC+2 in winter', () => {
    const result = sofiaLocalToUtc('2027-01-20T10:00')
    expect(result).toMatchObject({ ok: true, iso: '2027-01-20T08:00:00.000Z' })
  })

  it('uses UTC+3 in summer', () => {
    const result = sofiaLocalToUtc('2027-07-01T10:00')
    expect(result).toMatchObject({ ok: true, iso: '2027-07-01T07:00:00.000Z' })
  })

  it('handles the day of the spring clock change (03:00 -> 04:00, 28 March 2027)', () => {
    expect(sofiaLocalToUtc('2027-03-28T02:30')).toMatchObject({ ok: true, iso: '2027-03-28T00:30:00.000Z' })
    expect(sofiaLocalToUtc('2027-03-28T04:30')).toMatchObject({ ok: true, iso: '2027-03-28T01:30:00.000Z' })
  })

  it('rejects a local time that does not exist (skipped by the spring clock change)', () => {
    expect(sofiaLocalToUtc('2027-03-28T03:30')).toEqual({ ok: false, reason: 'nonexistent' })
  })

  it('rejects an ambiguous local time (repeated by the autumn clock change, 31 October 2027)', () => {
    expect(sofiaLocalToUtc('2027-10-31T03:30')).toEqual({ ok: false, reason: 'ambiguous' })
  })

  it('accepts unambiguous times on the autumn change day', () => {
    expect(sofiaLocalToUtc('2027-10-31T02:30')).toMatchObject({ ok: true, iso: '2027-10-30T23:30:00.000Z' })
    expect(sofiaLocalToUtc('2027-10-31T05:00')).toMatchObject({ ok: true, iso: '2027-10-31T03:00:00.000Z' })
  })

  it('rejects malformed values and impossible dates', () => {
    expect(sofiaLocalToUtc('')).toEqual({ ok: false, reason: 'invalid' })
    expect(sofiaLocalToUtc('2027-01-20')).toEqual({ ok: false, reason: 'invalid' })
    expect(sofiaLocalToUtc('2027-02-31T10:00')).toEqual({ ok: false, reason: 'invalid' })
  })

  it('gives the same result whatever time zone the browser is in', () => {
    const results = ['America/Los_Angeles', 'Asia/Tokyo', 'Europe/Sofia', 'UTC'].map((tz) => {
      process.env.TZ = tz
      const winter = sofiaLocalToUtc('2027-01-20T10:00')
      const summer = sofiaLocalToUtc('2027-07-01T10:00')
      return [winter.ok && winter.iso, summer.ok && summer.iso]
    })
    for (const r of results) expect(r).toEqual(['2027-01-20T08:00:00.000Z', '2027-07-01T07:00:00.000Z'])
  })
})

describe('sofiaOffsetMinutes', () => {
  it('is 120 in winter and 180 in summer', () => {
    expect(sofiaOffsetMinutes(Date.UTC(2027, 0, 15, 12))).toBe(120)
    expect(sofiaOffsetMinutes(Date.UTC(2027, 6, 15, 12))).toBe(180)
  })
})

describe('formatting', () => {
  it('shows instants in Sofia time', () => {
    // 08:00Z in January is 10:00 in Sofia.
    expect(formatSofiaDateTime('2027-01-20T08:00:00Z')).toContain('10:00')
    // 08:00Z in July is 11:00 in Sofia.
    expect(formatSofiaDateTime('2027-07-01T08:00:00Z')).toContain('11:00')
  })

  it('formats durations', () => {
    expect(formatDuration(150)).toBe('2 ч. 30 мин.')
    expect(formatDuration(30)).toBe('30 мин.')
    expect(formatDuration(60 * 24 * 2)).toBe('2 дн.')
  })

  it('builds the current Sofia wall-clock time', () => {
    expect(nowSofiaLocal(new Date('2027-01-20T08:00:00Z'))).toBe('2027-01-20T10:00')
    expect(nowSofiaLocal(new Date('2027-07-01T08:00:00Z'))).toBe('2027-07-01T11:00')
  })
})
