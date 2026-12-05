
import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Heart, MessageCircle, Navigation } from 'lucide-react'

import PlaceMedia from './PlaceMedia'
import { highlights, overview } from './placeHighlights'
import { apiRequest } from '../services/api'
import '../styles/PlaceCard.css'

// null price = unknown (not free!). See API.md "Field notes".
function priceLabel(price) {
  const min = price?.min_kd
  const max = price?.max_kd

  if (min == null) return 'Price unknown'
  if (min === 0 && (max == null || max === 0)) return 'Free'
  if (max == null) return `from ${min} KD`
  if (min === max) return `${min} KD`
  return `${min}–${max} KD`
}

// iPhone / iPad → Apple Maps, everyone else → Google Maps.
function directionsUrl(place) {
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent)
  return (isApple && place.directions_apple) || place.directions_google || null
}

export default function PlaceCard({ place }) {
  const [liked, setLiked] = useState(
    place.liked_by_me
  )

  const [likes, setLikes] = useState(
    place.likes_count
  )

  const [liking, setLiking] = useState(false)
  const [showReviews, setShowReviews] = useState(false)
  const [reviews, setReviews] = useState([])
  const [reviewText, setReviewText] = useState('')

  const [reviewCount, setReviewCount] = useState(
    place.reviews_count
  )

  const [loadingReviews, setLoadingReviews] = useState(false)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')

  async function toggleLike() {
    if (liking) return

    setLiking(true)
    setError('')

    const previousLiked = liked
    const previousLikes = likes

    setLiked(!liked)
    setLikes(likes + (liked ? -1 : 1))

    try {
      const data = await apiRequest(
        `/places/${place.id}/like`,
        {
          method: previousLiked ? 'DELETE' : 'POST'
        }
      )

      setLiked(data.liked_by_me)
      setLikes(data.likes_count)

    } catch (error) {
      setLiked(previousLiked)
      setLikes(previousLikes)
      setError(error.message)
    } finally {
      setLiking(false)
    }
  }

  async function toggleReviews() {
    if (showReviews) {
      setShowReviews(false)
      return
    }

    if (loadingReviews) {
      setShowReviews(true)
      return
    }

    setShowReviews(true)
    setLoadingReviews(true)
    setError('')

    try {
      const data = await apiRequest(
        `/places/${place.id}/reviews`
      )

      setReviews(data.reviews)

    } catch (error) {
      setError(error.message)
    } finally {
      setLoadingReviews(false)
    }
  }

  async function postReview(event) {
    event.preventDefault()

    if (
      !reviewText.trim() ||
      posting ||
      loadingReviews
    ) return

    setPosting(true)
    setError('')

    try {
      const data = await apiRequest(
        `/places/${place.id}/reviews`,
        {
          method: 'POST',
          body: JSON.stringify({
            text: reviewText.trim()
          })
        }
      )

      setReviews(previous => [
        data.review,
        ...previous
      ])

      setReviewCount(previous => previous + 1)
      setReviewText('')

    } catch (error) {
      setError(error.message)
    } finally {
      setPosting(false)
    }
  }

  return (
    <article className="place-card">

      <PlaceMedia place={place} />

      <div className="place-content">

        <div className="place-title">

          <h2>{place.name}</h2>

          <span className="place-price">
            {priceLabel(place.price)}
          </span>

        </div>

        {/* What the place is good for (from the cafés file): type, tags, seating */}
        {highlights(place).length > 0 && (
          <ul className="place-highlights" aria-label="Highlights">
            {highlights(place).map(({ key, label, icon: Icon }) => (
              <li key={key}>
                <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        )}

        <div className="place-meta">

          {place.area}

          {place.distance_km != null &&
            ` · ${Number(place.distance_km).toFixed(1)} km`
          }

          {place.hours && ` · ${place.hours}`}

        </div>

        {/* The place's own note; if it has none, a short overview built from its highlights */}
        <p className="place-description">
          {place.caption || overview(place)}
        </p>

        <div className="place-actions">

          <button
            className={`place-action ${liked ? 'liked' : ''}`}
            onClick={toggleLike}
            disabled={liking}
            aria-label={liked ? 'Unlike place' : 'Like place'}
            aria-pressed={liked}
          >

            <motion.span
              whileTap={{ scale: 0.85 }}
              transition={{ duration: 0.15 }}
            >
              <Heart
                size={23}
                strokeWidth={1.6}
                fill={liked ? 'currentColor' : 'none'}
              />
            </motion.span>

            {likes}

          </button>

          <button
            className="place-action"
            onClick={toggleReviews}
            aria-label="Show reviews"
            aria-expanded={showReviews}
          >

            <MessageCircle
              size={23}
              strokeWidth={1.6}
            />

            {reviewCount}

          </button>

          {directionsUrl(place) && (
            <a
              className="place-action place-directions"
              href={directionsUrl(place)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation
                size={21}
                strokeWidth={1.6}
              />
              Directions
            </a>
          )}

        </div>

        {error && (
          <p className="place-error" role="alert">
            {error}
          </p>
        )}

        <AnimatePresence>

          {showReviews && (

            <motion.section
              className="place-reviews"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >

              <div className="reviews-inner">

                <h3>Reviews.</h3>

                {loadingReviews && (
                  <p>Loading...</p>
                )}

                {!loadingReviews &&
                  reviews.length === 0 &&
                  !error && (
                    <p>No reviews yet.</p>
                  )
                }

                {reviews.map(review => (
                  <div
                    className="review-item"
                    key={review.id}
                  >

                    <strong>
                      {review.author?.name || 'Member'}
                    </strong>

                    <p>{review.text}</p>

                  </div>
                ))}

                <form
                  className="review-form"
                  onSubmit={postReview}
                >

                  <input
                    value={reviewText}
                    onChange={event =>
                      setReviewText(event.target.value)
                    }
                    placeholder="Write a review..."
                    aria-label="Write a review"
                    maxLength={1000}
                    required
                  />

                  <button
                    type="submit"
                    disabled={
                      posting ||
                      loadingReviews ||
                      !reviewText.trim()
                    }
                  >
                    {posting ? 'Posting...' : 'Post'}
                  </button>

                </form>

              </div>

            </motion.section>

          )}

        </AnimatePresence>

      </div>

    </article>
  )
}
