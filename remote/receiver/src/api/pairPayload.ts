export interface PairPayload {
  secret: string
  /** Set when the desktop is reachable through the relay. */
  handle?: string
}

/** Reads the desktop's QR code: a URL, or just its fragment, carrying `pair=<base64url(JSON)>`. */
export function parsePairPayload(text: string): PairPayload | null {
  const raw = new URLSearchParams(text.slice(text.indexOf('#') + 1)).get('pair')
  if (!raw) return null
  try {
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/')
    const { secret, handle } = JSON.parse(atob(base64)) as Partial<PairPayload>
    return secret ? { secret, handle } : null
  } catch {
    return null
  }
}

/**
 * The payload in this page's own address, if a camera app opened it. Taken out
 * of the address so a reload doesn't replay it and the secret doesn't linger.
 */
export function consumePairPayload(): PairPayload | null {
  const payload = parsePairPayload(location.hash)
  if (payload) history.replaceState(null, '', location.pathname + location.search)
  return payload
}

/** What the desktop calls this device when it asks to pair: "iPhone; CPU iPhone OS 26_1". */
export const defaultDeviceLabel = () => navigator.userAgent.split(/[()]/)[1] || 'browser'
