
import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Menu, X } from 'lucide-react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../services/supabase'
import '../styles/Navbar.css'

export default function Navbar({ session }) {
  const [isOpen, setIsOpen] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    setIsOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''

    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  const links = session
    ? [
        ['Home', '/'],
        ['Discover', '/feed'],
        ['Preferences', '/survey']
      ]
    : [
        ['Home', '/'],
        ['Get started', '/signup'],
        ['Sign in', '/login']
      ]

  async function logout() {
    // Go home first: otherwise the logged-in-only page we're on
    // redirects to /login the moment the session disappears.
    setIsOpen(false)
    navigate('/', { replace: true })

    const { error } = await supabase.auth.signOut()

    if (error) {
      setError(error.message)
    }
  }

  return (
    <>
      <header className="navbar">

        <Link to="/" className="wordmark">
          yalla out.
        </Link>

        <button
          className="menu-button"
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? <X size={26} /> : <Menu size={26} />}
        </button>

      </header>

      <AnimatePresence>
        {isOpen && (
          <motion.nav
            className="menu-overlay"
            initial={{ opacity: 0, y: -15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >
            <div className="menu-content">

              {links.map(([name, path], index) => (
                <div className="menu-link-mask" key={path}>
                  <motion.div
                    initial={{ y: '110%' }}
                    animate={{ y: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: index * 0.07
                    }}
                  >
                    <Link
                      to={path}
                      className="menu-link"
                      onClick={() => setIsOpen(false)}
                    >
                      {name}
                    </Link>
                  </motion.div>
                </div>
              ))}

              {session && (
                <button
                  className="logout-button"
                  onClick={logout}
                >
                  Sign out
                </button>
              )}

              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}

            </div>

            <div className="menu-brand">y.o.</div>

          </motion.nav>
        )}
      </AnimatePresence>
    </>
  )
}
