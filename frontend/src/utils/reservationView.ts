import type { Reservation, ReservationStatus } from '../types/api'

/**
 * How the UI groups a reservation. The backend only knows Pending/Confirmed/Cancelled/Completed and never
 * sets "Completed", so "past" is derived here from the end time. It is NOT shown as a backend status.
 */
export type ReservationGroup = 'upcoming' | 'past' | 'cancelled'

export function groupOf(reservation: Reservation, now: Date = new Date()): ReservationGroup {
  if (reservation.status === 'Cancelled') return 'cancelled'
  return new Date(reservation.endTime).getTime() <= now.getTime() ? 'past' : 'upcoming'
}

/** True while the reservation is running (started, not yet ended, not cancelled). */
export function isInProgress(reservation: Reservation, now: Date = new Date()): boolean {
  return (
    reservation.status !== 'Cancelled' &&
    new Date(reservation.startTime).getTime() <= now.getTime() &&
    new Date(reservation.endTime).getTime() > now.getTime()
  )
}

/** The backend only allows cancelling a reservation that has not started yet. */
export function canCancel(reservation: Reservation, now: Date = new Date()): boolean {
  return (
    (reservation.status === 'Confirmed' || reservation.status === 'Pending') &&
    new Date(reservation.startTime).getTime() > now.getTime()
  )
}

const STATUS_LABELS: Record<ReservationStatus, string> = {
  Pending: 'Чакаща',
  Confirmed: 'Потвърдена',
  Cancelled: 'Отказана',
  Completed: 'Завършена',
}

export function statusLabel(status: ReservationStatus): string {
  return STATUS_LABELS[status] ?? status
}
