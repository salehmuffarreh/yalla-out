
import { useState, useEffect } from 'react'
import { MotionConfig } from 'motion/react'
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation
} from 'react-router-dom'

import { supabase } from './services/supabase'

import Navbar from './components/Navbar'
import Home from './pages/Home'
import Auth from './pages/Auth'
import Survey from './pages/Survey'
import Feed from './pages/Feed'

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

function ProtectedRoute({ session, children }) {
  if (!session) {
    return <Navigate to="/login" replace />
  }

  return children
}

export default function App() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)
      setReady(true)
    })

    return () => subscription.unsubscribe()
  }, [])

  if (!ready) {
    return (
      <div className="app-loading">
        yalla out.
      </div>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>

        <ScrollToTop />

        <Navbar session={session} />

        <Routes>

          <Route
            path="/"
            element={<Home session={session} />}
          />

          <Route
            path="/signup"
            element={
              session
                ? <Navigate to="/survey" replace />
                : <Auth key="signup" mode="signup" />
            }
          />

          <Route
            path="/login"
            element={
              session
                ? <Navigate to="/survey" replace />
                : <Auth key="login" mode="login" />
            }
          />

          <Route
            path="/survey"
            element={
              <ProtectedRoute session={session}>
                <Survey />
              </ProtectedRoute>
            }
          />

          <Route
            path="/feed"
            element={
              <ProtectedRoute session={session}>
                <Feed />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />

        </Routes>

      </BrowserRouter>
    </MotionConfig>
  )
}
