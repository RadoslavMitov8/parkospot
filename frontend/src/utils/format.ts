import type { DayName } from '../types/api'

/** ParkingShare supports one currency: the euro. The backend stores plain decimal amounts (no currency code). */
export const CURRENCY = 'EUR'
export const CURRENCY_SYMBOL = '€'

const priceFormatter = new Intl.NumberFormat('bg-BG', { style: 'currency', currency: CURRENCY })

/** Formats an amount in euro, e.g. "4,00 €". Every price in the UI goes through this function. */
export function formatPrice(value: number): string {
  return priceFormatter.format(value)
}

/** Week order used by the UI (Monday first), with Bulgarian names. */
export const WEEK_DAYS: { value: DayName; label: string; short: string }[] = [
  { value: 'Monday', label: 'Понеделник', short: 'Пон' },
  { value: 'Tuesday', label: 'Вторник', short: 'Вт' },
  { value: 'Wednesday', label: 'Сряда', short: 'Ср' },
  { value: 'Thursday', label: 'Четвъртък', short: 'Четв' },
  { value: 'Friday', label: 'Петък', short: 'Пет' },
  { value: 'Saturday', label: 'Събота', short: 'Съб' },
  { value: 'Sunday', label: 'Неделя', short: 'Нед' },
]

export function dayLabel(day: DayName): string {
  return WEEK_DAYS.find((d) => d.value === day)?.label ?? day
}

/** Parses a decimal typed by a Bulgarian user ("2,50" or "2.50"). Returns NaN if it is not a number. */
export function parseDecimal(text: string): number {
  const normalized = text.trim().replace(',', '.')
  if (normalized === '' || !/^-?\d+(\.\d+)?$/.test(normalized)) return NaN
  return Number(normalized)
}

/** Link that opens the exact coordinates in OpenStreetMap (no API key needed). */
export function mapLink(latitude: number, longitude: number): string {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`
}
