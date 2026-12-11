// TypeScript shapes of the backend (ASP.NET Core) request and response DTOs.
// Property names are camelCase because that is how the API serializes JSON.

export type Role = 'Driver' | 'Owner' | 'Admin'

export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  roles: Role[]
}

export interface AuthResponse {
  token: string
  expiresAtUtc: string
  user: User
}

export interface RegisterRequest {
  email: string
  password: string
  firstName: string
  lastName: string
  /** Only "Driver" or "Owner" - the backend rejects anything else. */
  role: 'Driver' | 'Owner'
}

export interface LoginRequest {
  email: string
  password: string
}

export interface ParkingSpace {
  id: number
  ownerId: string
  ownerName: string
  title: string
  description: string | null
  address: string
  latitude: number
  longitude: number
  hourlyPrice: number
  isActive: boolean
  createdAt: string
}

export interface ParkingSpaceRequest {
  title: string
  description: string | null
  address: string
  latitude: number
  longitude: number
  hourlyPrice: number
  isActive?: boolean
}

/** Day names exactly as the API sends/accepts them (.NET DayOfWeek). */
export type DayName =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday'

export interface AvailabilityPeriod {
  id: number
  dayOfWeek: DayName
  /** "HH:mm" in Europe/Sofia local time. */
  startTime: string
  /** "HH:mm" or "24:00". */
  endTime: string
}

export interface AvailabilityPeriodRequest {
  dayOfWeek: DayName
  startTime: string
  endTime: string
}

export interface Availability {
  parkingSpaceId: number
  timeZone: string
  periods: AvailabilityPeriod[]
}

export interface ReservationRequest {
  parkingSpaceId: number
  /** ISO 8601 with "Z" or an offset. */
  startTime: string
  endTime: string
}

export interface ReservationQuote {
  parkingSpaceId: number
  available: boolean
  reason: string | null
  message: string | null
  startTime: string
  endTime: string
  durationMinutes: number
  hourlyPrice: number
  totalPrice: number | null
}

export type ReservationStatus = 'Pending' | 'Confirmed' | 'Cancelled' | 'Completed'

export interface Reservation {
  id: number
  parkingSpaceId: number
  parkingSpaceTitle: string
  parkingSpaceAddress: string
  driverName: string
  /** UTC. */
  startTime: string
  endTime: string
  totalPrice: number
  status: ReservationStatus
  createdAt: string
  cancelledAt: string | null
}

/** Error body returned by the API: { error, code?, errors? } or ASP.NET ProblemDetails. */
export interface ApiErrorBody {
  error?: string
  code?: string | null
  errors?: string[] | Record<string, string[]>
  title?: string
}
