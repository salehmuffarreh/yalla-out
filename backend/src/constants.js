// All the allowed survey answers in one place.
// The database has the same lists in CHECK constraints (migration 1),
// and API.md lists them for the frontend. Keep all three in sync!

const KINDS = ['cafes', 'restaurants', 'both'];

const SEATING = ['indoor', 'outdoor', 'no_preference'];

// "Where are we going?" — optional, defaults to 'area'.
const LOCATION_MODES = ['nearby', 'area', 'anywhere'];

// 'Nice view' replaced 'Sea view'. 'Sea view' is still ACCEPTED (old saved
// surveys) and matches the same places, but new UIs should show 'Nice view'.
const CAFE_TYPES = [
  'Study-friendly', 'Quiet', 'Specialty coffee', 'Desserts',
  'Cozy / aesthetic', 'Lively / social', 'Open late', 'Nice view',
  'Sea view', // deprecated alias of 'Nice view'
];

const FOOD_TYPES = [
  'Kuwaiti / Arabic', 'Burgers', 'Asian', 'Italian', 'Indian',
  'Seafood', 'Healthy', 'Breakfast', 'Steak / grill',
];

const MUST_HAVES = [
  'Wi-Fi', 'Power outlets', 'Easy parking', 'Kids area',
  'Wheelchair access', 'Takes reservations',
];

// Approximate centre of each area. Used by /feed when the user
// doesn't share their location.
const AREA_CENTERS = {
  'Jahra':             { lat: 29.3375, lng: 47.6581 },
  'Kuwait City':       { lat: 29.3759, lng: 47.9774 },
  'Salmiya':           { lat: 29.3339, lng: 48.0761 },
  'Hawalli':           { lat: 29.3328, lng: 48.0286 },
  'Farwaniya':         { lat: 29.2775, lng: 47.9586 },
  'Ahmadi':            { lat: 29.0769, lng: 48.0839 },
  'Mubarak Al-Kabeer': { lat: 29.1925, lng: 48.0989 },
};

const AREAS = Object.keys(AREA_CENTERS);

module.exports = { KINDS, SEATING, LOCATION_MODES, CAFE_TYPES, FOOD_TYPES, MUST_HAVES, AREAS, AREA_CENTERS };
