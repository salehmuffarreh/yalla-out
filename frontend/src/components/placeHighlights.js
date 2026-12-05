// Turns a place's data (type, tags, seating — from the cafés file) into
// the "highlights" shown under the name and price on every post.
//
//   highlights(place) → [{ key, label, icon }]   the little tags
//   overview(place)   → "A specialty coffee spot, open late, with indoor seating."
//                       (used when the place has no caption/note of its own)

import {
  Coffee,
  BookOpen,
  Eye,
  Moon,
  Sofa,
  Trees,
  Home,
  Store,
  Tag
} from 'lucide-react'

// Café tags → label + icon. 'Sea view' is the old name of 'Nice view'.
const TAGS = {
  'Specialty coffee': { label: 'Specialty coffee', icon: Coffee },
  'Study-friendly': { label: 'Good for studying', icon: BookOpen },
  'Nice view': { label: 'Nice view', icon: Eye },
  'Sea view': { label: 'Nice view', icon: Eye },
  'Cozy / aesthetic': { label: 'Cozy / aesthetic', icon: Sofa },
  'Open late': { label: 'Open late', icon: Moon }
}

const SEATING = {
  both: { label: 'Indoor + outdoor', icon: Trees },
  outdoor: { label: 'Outdoor seating', icon: Trees },
  indoor: { label: 'Indoor only', icon: Home }
}

export function highlights(place) {
  const items = []
  const seen = new Set()

  function add(key, label, icon) {
    if (seen.has(label)) return
    seen.add(label)
    items.push({ key, label, icon })
  }

  // "View spot" and chains come from the file's `type` column.
  if (place.type === 'View spot') add('type', 'View spot', Eye)
  if (place.type && place.type.startsWith('Chain')) add('type', 'Chain', Store)

  for (const tag of place.tags || []) {
    const known = TAGS[tag]
    // Restaurants' tags are food types (Burgers, Asian, …): show them as-is.
    if (known) add(tag, known.label, known.icon)
    else add(tag, tag, Tag)
  }

  const seating = SEATING[place.seating]
  if (seating) add('seating', seating.label, seating.icon)

  return items
}

function joinNicely(parts) {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

export function overview(place) {
  const tags = new Set((place.tags || []).map(tag => (tag === 'Sea view' ? 'Nice view' : tag)))
  const isCafe = place.kind === 'cafe'

  let start
  if (place.type === 'Specialty' || tags.has('Specialty coffee')) start = 'A specialty coffee spot'
  else if (place.type === 'View spot') start = 'A café with a view'
  else if (place.type && place.type.startsWith('Chain')) start = 'A branch of a coffee chain'
  else start = isCafe ? 'A café' : 'A restaurant'

  const traits = []
  if (tags.has('Study-friendly')) traits.push('good for studying')
  if (tags.has('Nice view') && place.type !== 'View spot') traits.push('with a nice view')
  if (tags.has('Cozy / aesthetic')) traits.push('cozy and aesthetic')
  if (tags.has('Open late')) traits.push(place.hours ? `open late (${place.hours})` : 'open late')

  if (place.seating === 'both') traits.push('with indoor and outdoor seating')
  else if (place.seating === 'outdoor') traits.push('with outdoor seating')
  else if (place.seating === 'indoor') traits.push('indoor seating only')

  return traits.length ? `${start}, ${joinNicely(traits)}.` : `${start}.`
}
