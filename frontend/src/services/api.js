
import { supabase } from './supabase'

const API_URL = import.meta.env.VITE_API_URL

export async function apiRequest(path, options = {}) {
  const {
    data: { session }
  } = await supabase.auth.getSession()

  if (!session) {
    throw new Error('Please sign in first.')
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`
    }
  })

  const data = await response.json()

  if (!response.ok) {
    const error = new Error(
      data.error?.message || 'Something went wrong.'
    )

    error.code = data.error?.code
    error.status = response.status
    error.details = data.error?.details

    throw error
  }

  return data
}
