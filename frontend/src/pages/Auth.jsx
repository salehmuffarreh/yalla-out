
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { supabase } from '../services/supabase'
import { apiRequest } from '../services/api'
import '../styles/Auth.css'

// Supabase's messages → plain words for users.
function friendlyAuthError(error) {
  const message = error?.message || ''

  if (/invalid login credentials/i.test(message)) return 'Wrong email or password.'
  if (/already registered|already exists/i.test(message)) return 'There is already an account with this email. Try signing in.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first (check your inbox).'
  if (/password should be at least/i.test(message)) return 'Your password needs at least 6 characters.'
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Please wait a minute and try again.'
  if (/failed to fetch|network/i.test(message)) return "Can't reach Yalla Out right now. Check your connection."

  return message || 'Something went wrong. Please try again.'
}

export default function Auth({ mode = 'signup' }) {
  const isSignup = mode === 'signup'
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()

    setLoading(true)
    setError('')
    setMessage('')

    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name: name.trim() }
          }
        })

        if (error) throw error

        if (!data.session) {
          setMessage(
            'Check your email to confirm your account, then sign in.'
          )
          return
        }
      } else {
        const { error } =
          await supabase.auth.signInWithPassword({
            email,
            password
          })

        if (error) throw error
      }

      try {
        await apiRequest('/me/preferences')
        navigate('/feed', { replace: true })
      } catch (error) {
        if (error.code === 'NO_PREFERENCES') {
          navigate('/survey', { replace: true })
        } else {
          throw error
        }
      }

    } catch (error) {
      setError(friendlyAuthError(error))
    } finally {
      setLoading(false)
    }
  }

  return (
    <motion.main
      className="auth-page"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }}
    >
      <Link to="/" className="back-link" aria-label="Back to home">
        <ArrowLeft size={22} />
      </Link>

      <div className="auth-content">

        <h1>
          {isSignup ? 'Join us.' : 'Welcome back.'}
        </h1>

        <form onSubmit={handleSubmit}>

          {isSignup && (
            <label className="auth-field">
              Name
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                autoComplete="name"
                required
              />
            </label>
          )}

          <label className="auth-field">
            Email
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              autoCapitalize="none"
              required
            />
          </label>

          <label className="auth-field">
            Password
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              minLength={isSignup ? 6 : undefined}
              autoComplete={
                isSignup ? 'new-password' : 'current-password'
              }
              required
            />
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          {message && (
            <p className="auth-message" role="status">
              {message}
            </p>
          )}

          <button
            type="submit"
            className="primary-link"
            disabled={loading}
          >
            {loading
              ? 'Please wait...'
              : isSignup
                ? 'Create account'
                : 'Sign in'}
            <ArrowUpRight size={22} />
          </button>

        </form>

        <Link
          to={isSignup ? '/login' : '/signup'}
          className="auth-switch"
        >
          {isSignup
            ? 'Already a member? Sign in'
            : 'New here? Create an account'}
        </Link>

      </div>
    </motion.main>
  )
}
