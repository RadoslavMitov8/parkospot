/** Reads the expiry ("exp", seconds since 1970) from a JWT without verifying it (the server does that). */
export function getTokenExpiryMs(token: string): number | null {
  try {
    const payload = token.split('.')[1]
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const exp = (JSON.parse(json) as { exp?: number }).exp
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

export function isTokenExpired(token: string, now: number = Date.now()): boolean {
  const expiry = getTokenExpiryMs(token)
  return expiry === null || expiry <= now
}
