import { supabase } from './supabase'

// In development leave VITE_API_URL empty: requests go to /api/... and Vite
// forwards them to the backend on localhost:3000 (see vite.config.js).
// In production set VITE_API_URL to the backend address, e.g. https://api.yallaout.com
export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')

// Calls the backend with the user's login token.
// Throws an Error with .code / .status / .details (see API.md "Errors").
export async function apiRequest(path, options = {}) {
  const {
    data: { session }
  } = await supabase.auth.getSession()

  if (!session) {
    const error = new Error('Please sign in first.')
    error.status = 401
    error.code = 'UNAUTHORIZED'
    throw error
  }

  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...options.headers,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${session.access_token}`
      }
    })
  } catch {
    // Network down, or the backend isn't running.
    const error = new Error("Can't reach Yalla Out right now. Check your connection and try again.")
    error.code = 'NETWORK_ERROR'
    throw error
  }

  // The backend always answers JSON, but a proxy or a crashed server might not.
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    // Our backend ALWAYS answers JSON. No JSON = something else answered
    // (backend not running, or the dev proxy isn't forwarding), so say that.
    const unreachable = !data

    const error = new Error(
      data?.error?.message ||
        (unreachable
          ? "Can't reach Yalla Out right now. Please try again in a moment."
          : response.status >= 500
            ? 'Something went wrong on our side. Please try again.'
            : 'Something went wrong.')
    )

    error.code = data?.error?.code || (unreachable ? 'NETWORK_ERROR' : undefined)
    error.status = response.status
    error.details = data?.error?.details

    // Login expired or invalid: sign out so the app shows the sign-in page
    // (otherwise /login would bounce straight back because a session still exists).
    if (response.status === 401) {
      await supabase.auth.signOut({ scope: 'local' })
    }

    throw error
  }

  return data
}
