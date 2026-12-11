import type { ApiErrorBody } from '../types/api'

/** Base URL of the backend. Configure it with VITE_API_URL (see .env.example). */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? 'http://localhost:5138').replace(/\/$/, '')

const TOKEN_KEY = 'parkingshare.token'

// ---- token storage -------------------------------------------------------------------------------------
// The JWT is kept in localStorage so the session survives a page refresh. Limitation: JavaScript on the page
// can read localStorage, so an XSS vulnerability could steal the token. React escapes all rendered text, we
// never use dangerouslySetInnerHTML, and the token expires after 2 hours. An httpOnly cookie would be safer
// but needs backend changes (see README).
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* storage unavailable: the session just will not survive a refresh */
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

// ---- errors --------------------------------------------------------------------------------------------
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number
  /** Machine-readable reason from the backend, e.g. "Overlap". */
  readonly code: string | null
  readonly details: string[]

  constructor(status: number, message: string, code: string | null = null, details: string[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

/** Called when a request that carried a token comes back 401 (token expired or invalid). */
let unauthorizedHandler: (() => void) | null = null
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

function collectDetails(body: ApiErrorBody): string[] {
  if (Array.isArray(body.errors)) return body.errors
  if (body.errors && typeof body.errors === 'object') return Object.values(body.errors).flat()
  return []
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  /** Send the bearer token when there is one. Defaults to true. */
  auth?: boolean
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = auth ? getToken() : null
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Network error')
  }

  if (response.ok) {
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  }

  let errorBody: ApiErrorBody = {}
  try {
    errorBody = (await response.json()) as ApiErrorBody
  } catch {
    /* empty or non-JSON body (e.g. a bare 401/403) */
  }

  if (response.status === 401 && token && unauthorizedHandler) unauthorizedHandler()

  throw new ApiError(
    response.status,
    errorBody.error ?? errorBody.title ?? response.statusText,
    errorBody.code ?? null,
    collectDetails(errorBody),
  )
}
