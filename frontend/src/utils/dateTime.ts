// Date and time policy of ParkingShare:
//  - The backend stores reservations in UTC and reads weekly availability as Europe/Sofia wall-clock time.
//  - A time the user picks in the booking form means Europe/Sofia time, NOT the browser's time zone.
//  - Times are always shown in Europe/Sofia.
// Everything here uses the built-in Intl API, which knows the Bulgarian daylight saving rules.

export const SOFIA_TZ = 'Europe/Sofia'

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: SOFIA_TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** The Sofia wall-clock time of an instant, expressed as if it were UTC (for easy arithmetic). */
function sofiaWallClockMs(utcMs: number): number {
  const p: Record<string, number> = {}
  for (const part of partsFormatter.formatToParts(new Date(utcMs))) {
    if (part.type !== 'literal') p[part.type] = Number(part.value)
  }
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
}

/** Offset of Europe/Sofia from UTC at a given instant, in minutes (120 in winter, 180 in summer). */
export function sofiaOffsetMinutes(utcMs: number): number {
  const flooredToSecond = Math.floor(utcMs / 1000) * 1000
  return (sofiaWallClockMs(flooredToSecond) - flooredToSecond) / 60000
}

export type SofiaConversion =
  | { ok: true; iso: string; date: Date }
  | { ok: false; reason: 'invalid' | 'nonexistent' | 'ambiguous' }

const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

/**
 * Converts the value of an <input type="datetime-local"> ("2027-01-20T10:00") - which the user means as
 * Sofia time - to an exact UTC instant.
 *  - "nonexistent": the time is skipped when clocks jump forward (e.g. 03:30 on the last Sunday of March).
 *  - "ambiguous": the time happens twice when clocks go back (e.g. 03:30 on the last Sunday of October).
 */
export function sofiaLocalToUtc(local: string): SofiaConversion {
  const match = LOCAL_PATTERN.exec(local)
  if (!match) return { ok: false, reason: 'invalid' }
  const [y, mo, d, h, mi] = match.slice(1).map(Number)
  const wall = Date.UTC(y, mo - 1, d, h, mi)

  // Reject impossible dates such as 2027-02-31 (Date.UTC would silently roll them over).
  const check = new Date(wall)
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    return { ok: false, reason: 'invalid' }
  }

  // The offset can only be one of the two values around this wall time (before/after a clock change).
  const DAY = 24 * 60 * 60 * 1000
  const offsets = new Set([sofiaOffsetMinutes(wall - DAY), sofiaOffsetMinutes(wall + DAY)])
  const valid: number[] = []
  for (const offset of offsets) {
    const utc = wall - offset * 60000
    if (sofiaOffsetMinutes(utc) === offset) valid.push(utc)
  }

  if (valid.length === 0) return { ok: false, reason: 'nonexistent' }
  if (valid.length > 1) return { ok: false, reason: 'ambiguous' }
  const date = new Date(valid[0])
  return { ok: true, date, iso: date.toISOString() }
}

/** The current time as a Sofia "YYYY-MM-DDTHH:mm" string, e.g. for the min attribute of a date input. */
export function nowSofiaLocal(now: Date = new Date()): string {
  return new Date(sofiaWallClockMs(now.getTime())).toISOString().slice(0, 16)
}

/** Formats an ISO instant in Sofia time, e.g. "20 яну 2027 г., 12:00 ч.". */
export function formatSofiaDateTime(iso: string): string {
  return new Intl.DateTimeFormat('bg-BG', {
    timeZone: SOFIA_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

/** Day, month and year only, in Sofia time. */
export function formatSofiaDate(iso: string): string {
  return new Intl.DateTimeFormat('bg-BG', {
    timeZone: SOFIA_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

/** "2 ч. 30 мин." for a number of minutes. */
export function formatDuration(minutes: number): string {
  const days = Math.floor(minutes / (24 * 60))
  const hours = Math.floor((minutes % (24 * 60)) / 60)
  const mins = minutes % 60
  const parts: string[] = []
  if (days) parts.push(`${days} дн.`)
  if (hours) parts.push(`${hours} ч.`)
  if (mins) parts.push(`${mins} мин.`)
  return parts.join(' ') || '0 мин.'
}
