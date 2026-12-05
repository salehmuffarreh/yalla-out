// Small, pure helpers for scripts/upload-photos.js (no network, easy to test).

const IMAGE_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB per picture

function extOf(filename) {
  const i = filename.lastIndexOf('.');
  return i === -1 ? '' : filename.slice(i).toLowerCase();
}

// 'image/jpeg' for a picture we accept, otherwise null.
function contentTypeFor(filename) {
  return IMAGE_TYPES[extOf(filename)] || null;
}

// Sort like a human: 2.jpg before 10.jpg.
function naturalSort(names) {
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

// credit.txt (optional, inside a café folder):
//   line 1 = who took the photos      e.g.  Sara Al-Ali
//   line 2 = link to them (optional)  e.g.  https://instagram.com/sara
function parseCredit(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const name = lines[0] || null;
  const url = lines[1] || null;
  if (url && !/^https?:\/\//i.test(url)) {
    throw new Error(`credit.txt line 2 must be a link starting with http:// or https:// (got "${url}")`);
  }
  return { author_name: name, author_url: url };
}

// Folder names → places, matching the café name exactly but ignoring capital letters.
function matchFolders(folderNames, places) {
  const byName = new Map(places.map((p) => [p.name.trim().toLowerCase(), p]));
  const matched = [];
  const unknown = [];
  for (const folder of folderNames) {
    const place = byName.get(folder.trim().toLowerCase());
    if (place) matched.push({ folder, place });
    else unknown.push(folder);
  }
  return { matched, unknown };
}

// Where a picture is stored in the bucket: <place id>/<safe file name>.
// Same file name → same path, which is how re-running skips what's already uploaded.
function storagePath(placeId, filename) {
  const ext = extOf(filename);
  const base = filename.slice(0, filename.length - ext.length).toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'photo';
  return `${placeId}/${base}${ext}`;
}

module.exports = { IMAGE_TYPES, MAX_BYTES, contentTypeFor, naturalSort, parseCredit, matchFolders, storagePath };
