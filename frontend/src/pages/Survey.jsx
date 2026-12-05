
import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LocateFixed,
  MapPin,
  Globe
} from 'lucide-react'
import { apiRequest } from '../services/api'
import '../styles/Survey.css'

const initialAnswers = {
  kind: '',
  budget_kd: 5,
  location_mode: '',
  area: '',
  seating: '',
  cafe_types: [],
  food_types: [],
  group_size: 1,
  must_haves: []
}

const questions = [
  {
    key: 'kind',
    title: 'What are you in the mood for?',
    options: [
      ['Cafés', 'cafes'],
      ['Restaurants', 'restaurants'],
      ['Both', 'both']
    ]
  },
  {
    key: 'budget_kd',
    title: "What's your budget?",
    type: 'range',
    min: 0,
    max: 30
  },
  {
  key: 'location_mode',
  title: 'Where are we going?',
  options: [
    ['Closest to me', 'nearby'],
    ['Choose an area', 'area'],
    ["Location doesn't matter", 'anywhere']
  ]
},
{
  key: 'area',
  title: 'Which area?',
  options: [
    'Jahra',
    'Kuwait City',
    'Salmiya',
    'Hawalli',
    'Farwaniya',
    'Ahmadi',
    'Mubarak Al-Kabeer'
  ]
},
  {
    key: 'seating',
    title: 'Inside or outside?',
    options: [
      ['Indoor', 'indoor'],
      ['Outdoor', 'outdoor'],
      ['No preference', 'no_preference']
    ]
  },
  {
    key: 'cafe_types',
    title: 'Your kind of café?',
    multiple: true,
    options: [
      'Study-friendly',
      'Quiet',
      'Specialty coffee',
      'Desserts',
      'Cozy / aesthetic',
      'Lively / social',
      'Open late',
      'Nice view'
    ]
  },
  {
    key: 'food_types',
    title: 'What are you craving?',
    multiple: true,
    options: [
      'Kuwaiti / Arabic',
      'Burgers',
      'Asian',
      'Italian',
      'Indian',
      'Seafood',
      'Healthy',
      'Breakfast',
      'Steak / grill'
    ]
  },
  {
    key: 'group_size',
    title: "Who's coming?",
    type: 'range',
    min: 1,
    max: 10
  },
  {
    key: 'must_haves',
    title: 'Anything you need?',
    multiple: true,
    options: [
      'Wi-Fi',
      'Power outlets',
      'Easy parking',
      'Kids area',
      'Wheelchair access',
      'Takes reservations'
    ]
  }
]
const locationIcons = {
  nearby: LocateFixed,
  area: MapPin,
  anywhere: Globe
}
export default function Survey() {
  const navigate = useNavigate()

  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState(initialAnswers)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Questions the user has already answered on this visit. Saved answers that
  // arrive late (slow connection) fill in everything EXCEPT these.
  const touched = useRef(new Set())

  // Editing preferences? Start from the saved answers instead of a blank survey.
  useEffect(() => {
    let cancelled = false

    apiRequest('/me/preferences')
      .then(({ preferences }) => {
        if (cancelled) return
        const saved = {
          kind: preferences.kind,
          budget_kd: preferences.budget_kd,
          location_mode: preferences.location_mode || 'area',
          area: preferences.area,
          seating: preferences.seating,
          // 'Sea view' was renamed 'Nice view'
          cafe_types: preferences.cafe_types.map(type =>
            type === 'Sea view' ? 'Nice view' : type
          ),
          food_types: preferences.food_types,
          group_size: preferences.group_size,
          must_haves: preferences.must_haves
        }
        setAnswers(current => {
          const merged = { ...saved }
          for (const key of touched.current) merged[key] = current[key]
          return merged
        })
      })
      .catch(error => {
        if (cancelled) return
        if (error.status === 401) navigate('/login', { replace: true })
        // NO_PREFERENCES = first time: keep the blank survey.
      })

    return () => {
      cancelled = true
    }
  }, [navigate])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  const visibleQuestions = questions.filter(question => {
  if (
    question.key === 'area' &&
    answers.location_mode !== 'area'
  ) return false

  if (
    question.key === 'cafe_types' &&
    answers.kind === 'restaurants'
  ) return false

  if (
    question.key === 'food_types' &&
    answers.kind === 'cafes'
  ) return false

  return true
    })

  // Answers can hide later questions (e.g. picking "Cafés" hides food),
  // so never point past the last visible question.
  const safeStep = Math.min(step, visibleQuestions.length - 1)
  const question = visibleQuestions[safeStep]
  const value = answers[question.key]
  const isLast = safeStep === visibleQuestions.length - 1

  const canContinue =
    question.multiple ||
    question.type === 'range' ||
    value !== ''

  function selectOption(option) {
    touched.current.add(question.key)
    setAnswers(previous => ({
      ...previous,
      [question.key]: question.multiple
        ? previous[question.key].includes(option)
          ? previous[question.key].filter(item => item !== option)
          : [...previous[question.key], option]
        : option
    }))
  }

  async function handleContinue() {
    if (!canContinue || loading) return

    setError('')

    if (!isLast) {
      setStep(safeStep + 1)
      return
    }

    setLoading(true)

    try {
      const payload = {
        ...answers,
        // The backend always needs an area: it's where distances are measured
        // from when the phone's location isn't available.
        area:
          answers.location_mode === 'area' && answers.area
            ? answers.area
            : answers.area || 'Kuwait City',
        cafe_types:
          answers.kind === 'restaurants' ? [] : answers.cafe_types,
        food_types:
          answers.kind === 'cafes' ? [] : answers.food_types
      }

      await apiRequest('/me/preferences', {
        method: 'PUT',
        body: JSON.stringify(payload)
      })

      navigate('/feed', { replace: true })

    } catch (error) {
      if (error.status === 401) {
        navigate('/login', { replace: true })
        return
      }

      setError(
        error.details?.join(' ') || error.message
      )
    } finally {
      setLoading(false)
    }
  }

  function rangeLabel() {
    if (question.key === 'budget_kd') {
      if (value === 0) return 'Free'
      if (value === 30) return '30+ KD'
      return `${value} KD`
    }

    if (value === 1) return 'Just me'
    if (value === 10) return '10+ people'
    return `${value} people`
  }

  return (
    <main className="survey-page">

      <div className="survey-top">
        <button
          className="survey-back"
          aria-label="Go back"
          onClick={() => {
            if (safeStep === 0) navigate("/")
            else setStep(safeStep - 1)
          }}
        >
          <ArrowLeft size={24} />
        </button>

        <span>
          {safeStep + 1} / {visibleQuestions.length}
        </span>
      </div>

      <div className="progress-track">
        <motion.div
          className="progress-fill"
          animate={{
            width: `${((safeStep + 1) / visibleQuestions.length) * 100}%`
          }}
          transition={{ duration: 0.4 }}
        />
      </div>

      <AnimatePresence mode="wait">

        <motion.section
          key={question.key}
          className="survey-question"
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{
            duration: 0.3,
            ease: [0.22, 1, 0.36, 1]
          }}
        >

          <h1>{question.title}</h1>

          {question.type === 'range' ? (
            <div className="range-section">

              <div className="range-value">
                {rangeLabel()}
              </div>

              <input
                type="range"
                min={question.min}
                max={question.max}
                step="1"
                value={value}
                aria-label={question.title}
                onChange={event =>
                  selectOption(Number(event.target.value))
                }
              />

              {question.key === 'budget_kd' && (
                <p className="survey-note">Per person</p>
              )}

            </div>
          ) : (
            <div className="survey-options">

              {question.options.map(option => {
                const label = Array.isArray(option)
                  ? option[0]
                  : option

                const optionValue = Array.isArray(option)
                  ? option[1]
                  : option

                const selected = question.multiple
                  ? value.includes(optionValue)
                  : value === optionValue
                const LocationIcon =
                     question.key === 'location_mode'
                    ? locationIcons[optionValue]
                    : null
                return (
                  <button
                    key={optionValue}
                    type="button"
                    aria-pressed={selected}
                    className={`survey-option ${
                      selected ? 'selected' : ''
                    }`}
                    onClick={() => selectOption(optionValue)}
                  >
                    <span className="option-content">
                        {LocationIcon && <LocationIcon size={20} />}
                         {label}
                    </span>
                    {selected && <Check size={20} />}
                  </button>
                )
              })}

              {question.multiple && (
                <p className="survey-note">
                  Select any, or skip.
                </p>
              )}

            </div>
          )}

        </motion.section>

      </AnimatePresence>

      <div className="survey-bottom">

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button
          className="primary-link"
          disabled={!canContinue || loading}
          onClick={handleContinue}
        >
          {loading
            ? 'Saving...'
            : isLast
              ? 'Find my spots'
              : 'Continue'}

          <ArrowRight size={22} />
        </button>

      </div>

    </main>
  )
}
