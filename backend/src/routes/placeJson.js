// Turns one database row (a "place_card", see migration 5) into the JSON
// shape the frontend gets. Keeping it in one function means /feed and
// /places/:id always return places in exactly the same format.
//
// NOTE FOR FRONTEND / AI CODING ASSISTANTS:
//   - `photo_items` is the field to render. Every photo from Google MUST be shown
//     with "Photo: <author_name>" linked to author_url (Google's rule).
//   - `photos` (plain URL list) is kept only so older code doesn't break.
//   - null means "unknown" for price.min_kd/max_kd, features and max_group_size.
//     Show "Price unknown" etc. — do NOT show 0.

const config = require('../config');

// The address photo URLs should start with, e.g. http://localhost:3000.
// PUBLIC_API_URL in .env wins; otherwise we use the address the request came to.
function baseUrlFrom(req) {
  return (config.publicApiUrl || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

// null/undefined -> null (unknown), anything else -> number
const numOrNull = (v) => (v === null || v === undefined ? null : Number(v));

// One photo -> { id, url, author_name, author_url, source }
function toPhotoItem(item, baseUrl) {
  const fromGoogle = Boolean(item.google_photo_name);
  return {
    id: item.id,
    // Google photos go through OUR proxy, so the Google key stays secret.
    url: fromGoogle ? `${baseUrl}/photos/${item.google_photo_name}` : item.url,
    author_name: item.author_name ?? null,
    author_url: item.author_url ?? null,
    source: fromGoogle ? 'google' : 'other',
  };
}

// Links that open turn-by-turn directions to the place in each maps app.
function directionsLinks(lat, lng) {
  return {
    directions_google: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    directions_apple: `https://maps.apple.com/?daddr=${lat},${lng}`,
  };
}

function toPlaceJson(row, baseUrl = '') {
  const photoItems = (row.photo_items || []).map((item) => toPhotoItem(item, baseUrl));
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,                 // 'cafe' | 'restaurant'
    area: row.area,
    logo_url: row.logo_url,
    caption: row.caption,
    photos: photoItems.map((p) => p.url),   // legacy: plain URLs, same order as photo_items
    photo_items: photoItems,                // USE THIS: URL + author credit
    price: {
      min_kd: numOrNull(row.price_min_kd),  // null = unknown
      max_kd: numOrNull(row.price_max_kd),  // null = unknown
    },
    distance_km: numOrNull(row.distance_km),
    lat: row.lat,
    lng: row.lng,
    ...directionsLinks(row.lat, row.lng),
    likes_count: Number(row.likes_count),
    liked_by_me: row.liked_by_me,
    reviews_count: Number(row.reviews_count),
    seating: row.seating,           // 'indoor' | 'outdoor' | 'both'
    tags: row.tags,
    features: row.features ?? null, // null = unknown
    max_group_size: row.max_group_size ?? null, // null = unknown
    opening_hours: row.opening_hours,
    // New in "cafes-and-photos":
    type: row.type ?? null,                 // e.g. 'Specialty', 'Chain (kept)', 'View spot'
    hours: row.hours ?? null,               // plain text, e.g. '7 AM–11 PM'
    website: row.website ?? null,           // website or Instagram
    google_maps_link: row.google_maps_link ?? null,
    google_place_id: row.google_place_id ?? null,
    rating: numOrNull(row.rating),          // currently always null
    review_count: numOrNull(row.review_count), // currently always null
  };
}

module.exports = { toPlaceJson, toPhotoItem, directionsLinks, baseUrlFrom };
