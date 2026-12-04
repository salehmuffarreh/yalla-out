// Turns one database row (a "place_card", see migration 3) into the JSON
// shape the frontend gets. Keeping it in one function means /feed and
// /places/:id always return places in exactly the same format.

function toPlaceJson(row) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,                 // 'cafe' | 'restaurant'
    area: row.area,
    logo_url: row.logo_url,
    caption: row.caption,
    photos: row.photos,             // array of URLs, in carousel order
    price: {
      min_kd: Number(row.price_min_kd),
      max_kd: Number(row.price_max_kd),
    },
    distance_km: row.distance_km === null ? null : Number(row.distance_km),
    lat: row.lat,
    lng: row.lng,
    likes_count: Number(row.likes_count),
    liked_by_me: row.liked_by_me,
    reviews_count: Number(row.reviews_count),
    seating: row.seating,
    tags: row.tags,
    features: row.features,
    max_group_size: row.max_group_size,
    opening_hours: row.opening_hours,
  };
}

module.exports = { toPlaceJson };
