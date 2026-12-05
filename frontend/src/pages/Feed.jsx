
import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { SlidersHorizontal } from 'lucide-react'

import { apiRequest } from '../services/api'
import PlaceCard from '../components/PlaceCard'
import '../styles/Feed.css'

export default function Feed() {
  const navigate = useNavigate()

  const [places, setPlaces] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function loadFeed() {
      setLoading(true)
      setError('')

      try {
        const data = await apiRequest('/feed', {
          method: 'POST',
          body: JSON.stringify({})
        })

        if (!cancelled) {
          setPlaces(data.places)
        }

      } catch (error) {
        if (cancelled) return

        if (error.code === 'NO_PREFERENCES') {
          navigate('/survey', { replace: true })
          return
        }

        if (error.status === 401) {
          navigate('/login', { replace: true })
          return
        }

        setError(error.message)

      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadFeed()

    return () => {
      cancelled = true
    }

  }, [navigate, retry])

  return (
    <main className="feed-page">

      <header className="feed-header">

        <div className="feed-heading-mask">
          <motion.h1
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            transition={{
              duration: 0.7,
              ease: [0.22, 1, 0.36, 1]
            }}
          >
            Discover.
          </motion.h1>
        </div>

        <Link
          to="/survey"
          className="preferences-link"
          aria-label="Change preferences"
        >
          <SlidersHorizontal
            size={24}
            strokeWidth={1.6}
          />
        </Link>

      </header>

      {loading && (
        <div
          className="feed-loading"
          role="status"
          aria-label="Loading places"
        >
          <div className="loading-photo" />
          <div className="loading-title" />
          <div className="loading-line" />
        </div>
      )}

      {!loading && error && (
        <div className="feed-empty" role="alert">

          <h2>Something went wrong.</h2>

          <p>{error}</p>

          <button
            onClick={() =>
              setRetry(previous => previous + 1)
            }
          >
            Try again
          </button>

        </div>
      )}

      {!loading &&
        !error &&
        places.length === 0 && (
          <div className="feed-empty">

            <h2>No matches.</h2>

            <p>Try changing your preferences.</p>

            <Link to="/survey">
              Edit preferences
            </Link>

          </div>
        )
      }

      {!loading && !error && (
        <section className="feed-posts">

          {places.map(place => (
            <PlaceCard
              key={place.id}
              place={place}
            />
          ))}

        </section>
      )}

    </main>
  )
}
