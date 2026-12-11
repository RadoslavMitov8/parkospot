import type { ParkingSpaceRequest } from '../types/api'
import { parseDecimal } from './format'

export interface SpaceFormValues {
  title: string
  description: string
  address: string
  hourlyPrice: string
  latitude: string
  longitude: string
  isActive: boolean
}

export type SpaceFormErrors = Partial<Record<keyof SpaceFormValues, string>>

/**
 * Same limits as the backend ParkingSpaceRequest: title 3-150, address 3-300, description up to 2000,
 * price 0.01-10000 with at most 2 decimals, latitude -90..90, longitude -180..180.
 */
export function validateSpaceForm(v: SpaceFormValues): { errors: SpaceFormErrors; request?: ParkingSpaceRequest } {
  const errors: SpaceFormErrors = {}
  const title = v.title.trim()
  const address = v.address.trim()
  const description = v.description.trim()

  if (title.length < 3 || title.length > 150) errors.title = 'Заглавието трябва да е между 3 и 150 символа.'
  if (address.length < 3 || address.length > 300) errors.address = 'Адресът трябва да е между 3 и 300 символа.'
  if (description.length > 2000) errors.description = 'Описанието може да е най-много 2000 символа.'

  const price = parseDecimal(v.hourlyPrice)
  if (Number.isNaN(price)) errors.hourlyPrice = 'Въведете цена, например 2,50.'
  else if (price < 0.01 || price > 10000) errors.hourlyPrice = 'Цената трябва да е между 0,01 и 10 000 на час.'
  else if (Math.round(price * 100) / 100 !== price) errors.hourlyPrice = 'Цената може да има най-много 2 цифри след десетичния знак.'

  const latitude = parseDecimal(v.latitude)
  if (Number.isNaN(latitude)) errors.latitude = 'Въведете географска ширина, например 42.6977.'
  else if (latitude < -90 || latitude > 90) errors.latitude = 'Географската ширина трябва да е между -90 и 90.'

  const longitude = parseDecimal(v.longitude)
  if (Number.isNaN(longitude)) errors.longitude = 'Въведете географска дължина, например 23.3219.'
  else if (longitude < -180 || longitude > 180) errors.longitude = 'Географската дължина трябва да е между -180 и 180.'

  if (Object.keys(errors).length > 0) return { errors }
  return {
    errors,
    request: {
      title,
      description: description || null,
      address,
      latitude,
      longitude,
      hourlyPrice: price,
      isActive: v.isActive,
    },
  }
}

/**
 * Maps apps copy coordinates as one text "42.6977, 23.3219". If the user pastes that into a coordinate
 * field, split it into both fields. Returns null if the text is not a coordinate pair.
 */
export function splitCoordinatePair(text: string): { latitude: string; longitude: string } | null {
  const match = /^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(text)
  return match ? { latitude: match[1], longitude: match[2] } : null
}
