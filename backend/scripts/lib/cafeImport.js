// Turns ONE row of backend/seed/cafes.csv into ONE row for the places table.
// Kept separate (and pure: no database) so it is easy to unit-test.
//
// Rules (agreed with the project owner):
//   kind = cafe, area = Kuwait City, location from latitude/longitude
//   seating = 'both' if outdoor = yes, else 'indoor'
//   tags: 'Specialty coffee' (type = Specialty), 'Nice view' (view = yes),
//         'Open late', 'Cozy / aesthetic', 'Study-friendly' (their columns = yes)
//   caption = note
//   price / features / group size: unknown -> NOT sent, so they stay NULL
//   rating / review_count: deliberately NOT imported (Google content); hours ARE imported

const yes = (value) => String(value || '').trim().toLowerCase() === 'yes';

function cafeRowToPlace(row) {
  const lat = Number(row.latitude);
  const lng = Number(row.longitude);
  if (!row.place_id) throw new Error(`"${row.name}": missing place_id`);
  if (!row.name) throw new Error(`row with place_id ${row.place_id}: missing name`);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error(`"${row.name}": bad latitude/longitude`);
  }

  const tags = [];
  if (row.type === 'Specialty') tags.push('Specialty coffee');
  if (yes(row.view)) tags.push('Nice view');
  if (yes(row.open_late)) tags.push('Open late');
  if (yes(row.cozy_aesthetic)) tags.push('Cozy / aesthetic');
  if (yes(row.study_friendly)) tags.push('Study-friendly');

  return {
    google_place_id: row.place_id,
    name: row.name,
    kind: 'cafe',
    area: 'Kuwait City',
    // PostGIS understands this text form: POINT(longitude latitude)
    location: `SRID=4326;POINT(${lng} ${lat})`,
    seating: yes(row.outdoor) ? 'both' : 'indoor',
    tags,
    caption: row.note || '',
    type: row.type || null,
    hours: row.hours && row.hours !== 'unknown' ? row.hours : null,
    website: row.website_or_instagram || null,
    google_maps_link: row.google_maps_link || null,
  };
}

module.exports = { cafeRowToPlace };
