import type { Reservation, ReservationQuote, ReservationRequest } from '../types/api'
import { request } from './client'

export const reservationsApi = {
  quote: (data: ReservationRequest) =>
    request<ReservationQuote>('/api/reservations/quote', { method: 'POST', body: data, auth: false }),
  create: (data: ReservationRequest) => request<Reservation>('/api/reservations', { method: 'POST', body: data }),
  listMine: () => request<Reservation[]>('/api/reservations/my'),
  listForOwner: () => request<Reservation[]>('/api/reservations/owner'),
  cancel: (id: number) => request<Reservation>(`/api/reservations/${id}/cancel`, { method: 'POST' }),
}
