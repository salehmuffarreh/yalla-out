// Small helpers for the Google Places API (New).
// Used by the photo proxy (src/routes/photos.js) and the photo scripts.
// The API key is sent as a header or query parameter FROM THE BACKEND only.
//
// Google rules we follow (see README "Google Places rules"):
//   - show "Photo: <author>" linked to the author, wherever a photo is shown
//   - show "Google Maps" next to Google content that isn't on a Google map
//   - place IDs may be stored; photo names "can expire" (photos:refresh fixes that)

const PLACES_BASE = 'https://places.googleapis.com/v1';

// Place Details with field mask "photos" -> up to 10 photos for one place.
// Returns [{ name, widthPx, heightPx, authorAttributions: [{ displayName, uri }] }]
async function fetchPlacePhotos(apiKey, googlePlaceId) {
  const res = await fetch(`${PLACES_BASE}/places/${encodeURIComponent(googlePlaceId)}`, {
    headers: {
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'photos', // only ask for (and pay for) what we need
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body?.error?.message || `HTTP ${res.status}`;
    const err = new Error(`Google Place Details failed: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return body.photos || [];
}

// The first author of a photo, with a full https:// link.
// (Google sometimes sends links starting with "//".)
function photoAuthor(photo) {
  const a = (photo.authorAttributions || [])[0] || {};
  let uri = a.uri || null;
  if (uri && uri.startsWith('//')) uri = `https:${uri}`;
  return { author_name: a.displayName || null, author_url: uri };
}

// URL of the actual image bytes for a photo name.
function photoMediaUrl(apiKey, photoName, maxWidthPx) {
  return `${PLACES_BASE}/${photoName}/media?maxWidthPx=${maxWidthPx}&key=${encodeURIComponent(apiKey)}`;
}

module.exports = { fetchPlacePhotos, photoAuthor, photoMediaUrl };
