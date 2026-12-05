import { useState, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { MapContainer, TileLayer, Marker } from 'react-leaflet'
import L from 'leaflet'

import placeholderPhoto from '../images/placeholder.JPG'
import 'leaflet/dist/leaflet.css'
import '../styles/PlaceMedia.css'

const mapIcon = L.divIcon({
  className: 'custom-map-marker',
  html: '<div class="marker-dot"></div>',
  iconSize: [44, 44],
  iconAnchor: [22, 22]
})

// Carousel: every approved photo (place.photo_items, already in order), then the map.
// Places without photos show the placeholder picture instead.
// Photo credits are required — see frontend/AI_NOTES.md.
export default function PlaceMedia({ place }) {
  const [index, setIndex] = useState(0)
  const [failed, setFailed] = useState({})
  const touchStart = useRef(null)

  const position = [Number(place.lat), Number(place.lng)]

  const hasLocation =
    place.lat != null &&
    place.lng != null &&
    Number.isFinite(position[0]) &&
    Number.isFinite(position[1])

  const photos = (place.photo_items || []).filter(photo => photo.url && !failed[photo.id])
  const photoSlides = photos.length
    ? photos
    : [{ id: 'placeholder', url: placeholderPhoto, placeholder: true }]

  const slideCount = photoSlides.length + (hasLocation ? 1 : 0)
  const current = Math.min(index, slideCount - 1)
  const mapIndex = hasLocation ? photoSlides.length : -1
  const onMap = current === mapIndex

  function go(to) {
    setIndex(Math.max(0, Math.min(slideCount - 1, to)))
  }

  function handleTouchStart(event) {
    touchStart.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY
    }
  }

  function handleTouchEnd(event) {
    if (!touchStart.current) return

    const x = event.changedTouches[0].clientX - touchStart.current.x
    const y = event.changedTouches[0].clientY - touchStart.current.y

    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y)) {
      go(current + (x < 0 ? 1 : -1))
    }

    touchStart.current = null
  }

  return (
    <div className="place-media">

      <motion.div
        className="media-track"
        style={{ width: `${slideCount * 100}%` }}
        animate={{ x: `${-(current * 100) / slideCount}%` }}
        transition={{
          duration: 0.28,
          ease: [0.22, 1, 0.36, 1]
        }}
      >

        {photoSlides.map((photo, photoIndex) => (
          <div
            key={photo.id}
            className="media-slide photo-slide"
            style={{ width: `${100 / slideCount}%` }}
            onTouchStart={onMap ? undefined : handleTouchStart}
            onTouchEnd={onMap ? undefined : handleTouchEnd}
            onTouchCancel={() => {
              touchStart.current = null
            }}
            aria-hidden={photoIndex !== current}
          >

            <img
              src={photo.url}
              alt={photo.placeholder ? '' : `${place.name} — photo ${photoIndex + 1}`}
              draggable={false}
              loading={photoIndex === 0 ? 'eager' : 'lazy'}
              decoding="async"
              onError={() => {
                // Broken or expired photo: drop it and show the next one.
                if (!photo.placeholder) {
                  setFailed(previous => ({ ...previous, [photo.id]: true }))
                }
              }}
            />

            {!photo.placeholder && (photo.author_name || photo.source === 'google') && (
              <div className="photo-credit">
                {photo.author_name && (
                  <span>
                    Photo:{' '}
                    {photo.author_url ? (
                      <a
                        href={photo.author_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        tabIndex={photoIndex === current ? 0 : -1}
                      >
                        {photo.author_name}
                      </a>
                    ) : (
                      photo.author_name
                    )}
                  </span>
                )}
                {photo.source === 'google' && (
                  <span translate="no">Google Maps</span>
                )}
              </div>
            )}

          </div>
        ))}

        {hasLocation && (
          <div
            className="media-slide map-slide"
            style={{ width: `${100 / slideCount}%` }}
            aria-hidden={!onMap}
          >

            {onMap && (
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
                    href={
                      place.google_maps_link ||
                      `https://www.google.com/maps/search/?api=1&query=${position[0]},${position[1]}`
                    }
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

          </div>
        )}

      </motion.div>

      {current > 0 && (
        <button
          className="media-button back-button"
          onClick={() => go(current - 1)}
          aria-label={onMap ? 'Back to photos' : 'Previous photo'}
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </button>
      )}

      {current < slideCount - 1 && (
        <button
          className="media-button next-button"
          onClick={() => go(current + 1)}
          aria-label={current + 1 === mapIndex ? 'Show map' : 'Next photo'}
        >
          <ArrowRight size={20} strokeWidth={1.5} />
        </button>
      )}

      {slideCount > 1 && (
        <div className="media-dots" aria-hidden="true">
          {Array.from({ length: slideCount }, (_, dot) => (
            <span
              key={dot}
              className={`media-dot ${dot === current ? 'active' : ''} ${dot === mapIndex ? 'map-dot' : ''}`}
            />
          ))}
        </div>
      )}

    </div>
  )
}
