import { sofiaLocalToUtc } from './dateTime'
import type { SofiaConversion } from './dateTime'

export const MIN_MINUTES = 30
export const MAX_MINUTES = 7 * 24 * 60

export type PeriodResult =
  | { ok: true; startIso: string; endIso: string; minutes: number }
  | { ok: false; message: string }

function explain(result: Extract<SofiaConversion, { ok: false }>, which: 'началото' | 'края'): string {
  switch (result.reason) {
    case 'nonexistent':
      return `Часът за ${which} не съществува, защото тогава часовникът се премества напред (лятно часово време). Изберете друг час.`
    case 'ambiguous':
      return `Часът за ${which} се повтаря, защото тогава часовникът се премества назад (зимно часово време). Изберете друг час.`
    default:
      return `Въведете валидна дата и час за ${which}.`
  }
}

/**
 * Turns the two datetime-local values (meant as Europe/Sofia time) into UTC ISO strings and applies the same
 * rules as the backend, so most mistakes are caught before a request is sent. The backend still re-checks all.
 */
export function parseBookingPeriod(startLocal: string, endLocal: string, now: Date = new Date()): PeriodResult {
  if (!startLocal || !endLocal) return { ok: false, message: 'Изберете начало и край на резервацията.' }

  const start = sofiaLocalToUtc(startLocal)
  if (!start.ok) return { ok: false, message: explain(start, 'началото') }
  const end = sofiaLocalToUtc(endLocal)
  if (!end.ok) return { ok: false, message: explain(end, 'края') }

  const minutes = (end.date.getTime() - start.date.getTime()) / 60000
  if (minutes <= 0) return { ok: false, message: 'Краят трябва да е след началото.' }
  if (start.date.getTime() <= now.getTime()) return { ok: false, message: 'Началото трябва да е в бъдещето.' }
  if (minutes < MIN_MINUTES) return { ok: false, message: `Минималната продължителност е ${MIN_MINUTES} минути.` }
  if (minutes > MAX_MINUTES) return { ok: false, message: 'Максималната продължителност е 7 дни.' }

  return { ok: true, startIso: start.iso, endIso: end.iso, minutes }
}
