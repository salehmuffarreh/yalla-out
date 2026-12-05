
import { useState, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { MapContainer, TileLayer, Marker } from 'react-leaflet'
import L from 'leaflet'

import 'leaflet/dist/leaflet.css'
import '../styles/PlaceMedia.css'

const mapIcon = L.divIcon({
  className: 'custom-map-marker',
  html: '<div class="marker-dot"></div>',
  iconSize: [44, 44],
  iconAnchor: [22, 22]
})

export default function PlaceMedia({ place }) {
  const [showMap, setShowMap] = useState(false)
  const touchStart = useRef(null)

  const position = [
    Number(place.lat),
    Number(place.lng)
  ]

  const hasLocation =
    place.lat != null &&
    place.lng != null &&
    Number.isFinite(position[0]) &&
    Number.isFinite(position[1])

  function handleTouchStart(event) {
    touchStart.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY
    }
  }

  function handleTouchEnd(event) {
    if (!touchStart.current) return

    const x =
      event.changedTouches[0].clientX -
      touchStart.current.x

    const y =
      event.changedTouches[0].clientY -
      touchStart.current.y

    if (
      x < -45 &&
      Math.abs(x) > Math.abs(y) &&
      hasLocation
    ) {
      setShowMap(true)
    }

    touchStart.current = null
  }

  return (
    <div className="place-media">

      <motion.div
        className="media-track"
        animate={{ x: showMap ? '-50%' : '0%' }}
        transition={{
          duration: 0.28,
          ease: [0.22, 1, 0.36, 1]
        }}
      >

        <div
          className="media-slide photo-slide"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => {
            touchStart.current = null
          }}
          aria-hidden={showMap}
        >

          <img
            src="src/images/placeholder.jpg"
            alt="Temporary place photograph"
            draggable={false}
            loading="lazy"
            decoding="async"
          />

          {hasLocation && (
            <button
              className="media-button next-button"
              onClick={() => setShowMap(true)}
              aria-label="Show map"
              tabIndex={showMap ? -1 : 0}
            >
              <ArrowRight size={20} strokeWidth={1.5} />
            </button>
          )}

        </div>

        <div
          className="media-slide map-slide"
          aria-hidden={!showMap}
        >

          {showMap && hasLocation && (
            <>

              <MapContainer
                center={position}
                zoom={16}
                zoomControl={false}
                scrollWheelZoom={false}
                dragging={true}
                zoomAnimation={false}
                fadeAnimation={false}
                style={{
                  width: '100%',
                  height: '100%'
                }}
              >

                <TileLayer
                  className="editorial-map-tiles"
                  url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  maxZoom={19}
                />

                <Marker
                  position={position}
                  icon={mapIcon}
                  interactive={false}
                  keyboard={false}
                />

              </MapContainer>

              <div className="map-place-label">

                <div className="map-place-info">
                  <span className="map-area">
                    {place.area}
                  </span>

                  <span className="map-place-name">
                    {place.name}
                  </span>
                </div>

                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${position[0]},${position[1]}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open in Google Maps"
                >
                  <ArrowUpRight
                    size={24}
                    strokeWidth={1.5}
                  />
                </a>

              </div>

            </>
          )}

          <button
            className="media-button back-button"
            onClick={() => setShowMap(false)}
            aria-label="Back to photo"
            tabIndex={showMap ? 0 : -1}
          >
            <ArrowLeft size={20} strokeWidth={1.5} />
          </button>

        </div>

      </motion.div>

    </div>
  )
}
