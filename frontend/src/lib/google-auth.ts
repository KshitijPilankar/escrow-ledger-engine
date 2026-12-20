/** Full page navigation, not a fetch: Spring Security redirects from here to Google. */
export const GOOGLE_SIGN_IN_URL = '/oauth2/authorization/google'

const METHOD_KEY = 'last_auth_method'
const RETURN_KEY = 'escrow.google-return'

export type AuthMethod = 'google' | 'email'

export function rememberAuthMethod(method: AuthMethod): void {
  try {
    localStorage.setItem(METHOD_KEY, method)
  } catch {
    /* storage can be blocked */
  }
}

export function lastAuthWasGoogle(): boolean {
  try {
    return localStorage.getItem(METHOD_KEY) === 'google'
  } catch {
    return false
  }
}

/** Call right before leaving for Google. `returnTo` is the route to open afterwards. */
export function leaveForGoogle(returnTo: string): void {
  rememberAuthMethod('google')
  try {
    sessionStorage.setItem(RETURN_KEY, returnTo)
  } catch {
    /* storage can be blocked */
  }
}

/**
 * The server sends a finished Google sign-in to /app/, which is the public home page. Run before the router
 * starts: it swaps that address for the page the visitor was heading to. Any other landing (a cancelled
 * sign-in, say) only forgets the saved route.
 */
export function resumeAfterGoogle(base: string): void {
  try {
    const returnTo = sessionStorage.getItem(RETURN_KEY)
    if (!returnTo) return
    sessionStorage.removeItem(RETURN_KEY)
    if (window.location.pathname === base) window.history.replaceState(null, '', base.replace(/\/$/, '') + returnTo)
  } catch {
    /* storage can be blocked */
  }
}
