
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { supabase } from '../services/supabase'
import { apiRequest } from '../services/api'
import '../styles/Auth.css'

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
      setError(error.message)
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
      <Link to="/" className="back-link">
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
