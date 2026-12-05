
import { motion } from 'motion/react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import heroImage from '../images/hero.JPG'
import '../styles/Home.css'

const ease = [0.22, 1, 0.36, 1]

export default function Home({ session }) {
  return (
    <main className="home">

      <section className="hero">

        <motion.div
          className="hero-image-container"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            duration: 0.4,
            ease
          }}
        >
          <img
            src={heroImage}
            alt=""
            className="hero-image"
            fetchPriority="high"
          />
        </motion.div>

        <div className="hero-content">

          <h1 className="hero-heading">

            {['Find your', 'next spot.'].map((line, index) => (
              <span className="text-mask" key={line}>

                <motion.span
                  initial={{ y: '110%' }}
                  animate={{ y: 0 }}
                  transition={{
                    duration: 0.5,
                    delay: index * 0.06,
                    ease
                  }}
                >
                  {line}
                </motion.span>

              </span>
            ))}

          </h1>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{
              delay: 0.15,
              duration: 0.35
            }}
          >

            <p className="hero-bio">
              Find cafés and restaurants in Kuwait,
              tailored to your taste, budget and location. YUUR
            </p>

            <Link
              to={session ? '/feed' : '/signup'}
              className="primary-link"
            >
              {session ? 'Discover' : 'Get started'}
              <ArrowUpRight size={22} />
            </Link>

            {!session && (
              <Link
                to="/login"
                className="signin-link"
              >
                Already a member? Sign in
              </Link>
            )}

          </motion.div>

        </div>

      </section>

    </main>
  )
}
