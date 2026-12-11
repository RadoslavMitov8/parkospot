import type {
  Availability,
  AvailabilityPeriod,
  AvailabilityPeriodRequest,
  ParkingSpace,
  ParkingSpaceRequest,
} from '../types/api'
import { request } from './client'

export const parkingSpacesApi = {
  listActive: () => request<ParkingSpace[]>('/api/parking-spaces'),
  // The token is sent when present, so an owner can open their own inactive space.
  get: (id: number) => request<ParkingSpace>(`/api/parking-spaces/${id}`),
  listMine: () => request<ParkingSpace[]>('/api/parking-spaces/my'),
  create: (data: ParkingSpaceRequest) => request<ParkingSpace>('/api/parking-spaces', { method: 'POST', body: data }),
  update: (id: number, data: ParkingSpaceRequest) =>
    request<ParkingSpace>(`/api/parking-spaces/${id}`, { method: 'PUT', body: data }),
  deactivate: (id: number) => request<void>(`/api/parking-spaces/${id}`, { method: 'DELETE' }),
}

export const availabilityApi = {
  get: (spaceId: number) => request<Availability>(`/api/parking-spaces/${spaceId}/availability`),
  create: (spaceId: number, data: AvailabilityPeriodRequest) =>
    request<AvailabilityPeriod>(`/api/parking-spaces/${spaceId}/availability`, { method: 'POST', body: data }),
  update: (spaceId: number, periodId: number, data: AvailabilityPeriodRequest) =>
    request<AvailabilityPeriod>(`/api/parking-spaces/${spaceId}/availability/${periodId}`, {
      method: 'PUT',
      body: data,
    }),
  remove: (spaceId: number, periodId: number) =>
    request<void>(`/api/parking-spaces/${spaceId}/availability/${periodId}`, { method: 'DELETE' }),
}
