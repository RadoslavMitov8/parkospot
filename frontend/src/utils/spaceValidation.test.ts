import { describe, expect, it } from 'vitest'
import { splitCoordinatePair, validateSpaceForm } from './spaceValidation'
import type { SpaceFormValues } from './spaceValidation'

const valid: SpaceFormValues = {
  title: 'Гараж в центъра',
  description: '  Покрит гараж  ',
  address: 'бул. Витоша 1, София',
  hourlyPrice: '2,50',
  latitude: '42.6977',
  longitude: '23.3219',
  isActive: true,
}

describe('validateSpaceForm', () => {
  it('accepts valid data and builds the exact backend request', () => {
    const { errors, request } = validateSpaceForm(valid)
    expect(errors).toEqual({})
    expect(request).toEqual({
      title: 'Гараж в центъра',
      description: 'Покрит гараж',
      address: 'бул. Витоша 1, София',
      latitude: 42.6977,
      longitude: 23.3219,
      hourlyPrice: 2.5,
      isActive: true,
    })
  })

  it('sends null for an empty description', () => {
    expect(validateSpaceForm({ ...valid, description: '   ' }).request?.description).toBeNull()
  })

  it.each([
    ['title', { title: 'ab' }],
    ['address', { address: '' }],
    ['description', { description: 'x'.repeat(2001) }],
    ['hourlyPrice', { hourlyPrice: '0' }],
    ['hourlyPrice', { hourlyPrice: '10000.01' }],
    ['hourlyPrice', { hourlyPrice: '1.999' }],
    ['hourlyPrice', { hourlyPrice: 'много' }],
    ['latitude', { latitude: '91' }],
    ['latitude', { latitude: '' }],
    ['longitude', { longitude: '-181' }],
  ] as const)('rejects invalid %s', (field, change) => {
    const { errors, request } = validateSpaceForm({ ...valid, ...change })
    expect(errors[field]).toBeTruthy()
    expect(request).toBeUndefined()
  })

  it('accepts the boundary values', () => {
    const { errors } = validateSpaceForm({ ...valid, hourlyPrice: '10000', latitude: '-90', longitude: '180' })
    expect(errors).toEqual({})
  })
})

describe('splitCoordinatePair', () => {
  it('splits "lat, lon" copied from a map', () => {
    expect(splitCoordinatePair('42.6977, 23.3219')).toEqual({ latitude: '42.6977', longitude: '23.3219' })
    expect(splitCoordinatePair('42,6977 23,3219')).toEqual({ latitude: '42,6977', longitude: '23,3219' })
  })

  it('ignores ordinary single numbers', () => {
    expect(splitCoordinatePair('42.6977')).toBeNull()
    expect(splitCoordinatePair('abc, def')).toBeNull()
  })
})
