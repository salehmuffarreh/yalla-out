// Logic for the plain test page. No frameworks — just the browser's DOM API.
//
// How login works here:
//   1. supabase-js (loaded from a CDN) signs you up / logs you in directly
//      with Supabase Auth and keeps your session in the browser.
//   2. For every API call we send your access token to OUR backend in the
//      "Authorization: Bearer <token>" header. The backend checks it.

// ---------- answer options (must match backend/src/constants.js) ----------
const AREAS = ['Jahra', 'Kuwait City', 'Salmiya', 'Hawalli', 'Farwaniya', 'Ahmadi', 'Mubarak Al-Kabeer'];
const CAFE_TYPES = ['Study-friendly', 'Quiet', 'Specialty coffee', 'Desserts',
  'Cozy / aesthetic', 'Lively / social', 'Open late', 'Sea view'];
const FOOD_TYPES = ['Kuwaiti / Arabic', 'Burgers', 'Asian', 'Italian', 'Indian',
  'Seafood', 'Healthy', 'Breakfast', 'Steak / grill'];
const MUST_HAVES = ['Wi-Fi', 'Power outlets', 'Easy parking', 'Kids area',
  'Wheelchair access', 'Takes reservations'];

const $ = (id) => document.getElementById(id);
const sb = window.supabase.createClient(
  window.YALLA_CONFIG.supabaseUrl,
  window.YALLA_CONFIG.supabaseAnonKey
);

// ---------- log: every request + raw response goes here ----------
function log(title, data) {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  $('log').textContent = `[${new Date().toLocaleTimeString()}] ${title}\n${text}\n\n` + $('log').textContent;
}
$('btn-clear-log').onclick = () => { $('log').textContent = ''; };

// Show an error on screen right where it happened (plus in the log).
function showError(where, err) {
  const msg = err && err.body ? JSON.stringify(err.body, null, 2) : String(err && err.message || err);
  alert(`ERROR in ${where}:\n${msg}`);
  log(`ERROR in ${where}`, msg);
}

// ---------- calling our backend ----------
async function api(method, path, body) {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null;
  try { json = await res.json(); } catch { /* empty body */ }
  log(`${method} ${path} -> ${res.status}`, { sent: body ?? null, received: json });

  if (!res.ok) {
    const err = new Error(json?.error?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

// =====================================================================
// 1. AUTH
// =====================================================================
function credentials() {
  return { email: $('auth-email').value.trim(), password: $('auth-password').value };
}

$('btn-signup').onclick = async () => {
  const { email, password } = credentials();
  const { data, error } = await sb.auth.signUp({
    email, password, options: { data: { name: $('auth-name').value.trim() } },
  });
  log('sb.auth.signUp', { data, error });
  if (error) return showError('Sign up', error);
  if (!data.session) alert('Signed up! Check your email to confirm, then log in. ' +
    '(Turn off "Confirm email" in Supabase → Authentication → Sign In / Providers → Email to skip this while testing.)');
};

$('btn-login').onclick = async () => {
  const { data, error } = await sb.auth.signInWithPassword(credentials());
  log('sb.auth.signInWithPassword', { user: data?.user?.email ?? null, error });
  if (error) showError('Log in', error);
};

$('btn-logout').onclick = async () => {
  const { error } = await sb.auth.signOut();
  log('sb.auth.signOut', { error });
  if (error) showError('Log out', error);
};

// Runs on page load and whenever you log in/out.
sb.auth.onAuthStateChange((event, session) => {
  $('auth-status').textContent = session
    ? `logged in as ${session.user.email} (user id ${session.user.id})`
    : 'logged out';
  if (session && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
    // setTimeout avoids calling Supabase from inside its own callback.
    setTimeout(loadSurvey, 0);
  }
  if (!session) { $('feed').textContent = ''; $('feed-summary').textContent = ''; }
});

// =====================================================================
// 2. SURVEY
// =====================================================================
function makeCheckboxes(containerId, name, options) {
  for (const option of options) {
    const label = document.createElement('label');
    label.innerHTML = `<input type="checkbox" name="${name}"> `;
    label.querySelector('input').value = option;
    label.append(option);
    $(containerId).append(label, document.createElement('br'));
  }
}
makeCheckboxes('cafe_types', 'cafe_types', CAFE_TYPES);
makeCheckboxes('food_types', 'food_types', FOOD_TYPES);
makeCheckboxes('must_haves', 'must_haves', MUST_HAVES);
for (const area of AREAS) $('area').add(new Option(area, area));

function updateSliderLabels() {
  const b = Number($('budget_kd').value);
  $('budget_label').textContent = b === 0 ? '0 KD (free only)' : b === 30 ? '30+ KD' : `up to ${b} KD`;
  const g = Number($('group_size').value);
  $('group_label').textContent = g === 1 ? '1 (just me)' : g === 10 ? '10+ people' : `${g} people`;
}
$('budget_kd').oninput = updateSliderLabels;
$('group_size').oninput = updateSliderLabels;
updateSliderLabels();

const checkedValues = (name) =>
  [...document.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => i.value);

function readSurvey() {
  return {
    kind: document.querySelector('input[name="kind"]:checked')?.value,
    budget_kd: Number($('budget_kd').value),
    area: $('area').value,
    seating: document.querySelector('input[name="seating"]:checked')?.value,
    cafe_types: checkedValues('cafe_types'),
    food_types: checkedValues('food_types'),
    group_size: Number($('group_size').value),
    must_haves: checkedValues('must_haves'),
  };
}

function fillSurvey(p) {
  document.querySelector(`input[name="kind"][value="${p.kind}"]`).checked = true;
  document.querySelector(`input[name="seating"][value="${p.seating}"]`).checked = true;
  $('budget_kd').value = p.budget_kd;
  $('group_size').value = p.group_size;
  $('area').value = p.area;
  for (const name of ['cafe_types', 'food_types', 'must_haves']) {
    for (const box of document.querySelectorAll(`input[name="${name}"]`)) {
      box.checked = p[name].includes(box.value);
    }
  }
  updateSliderLabels();
}

async function loadSurvey() {
  try {
    const { preferences } = await api('GET', '/me/preferences');
    fillSurvey(preferences);
  } catch (err) {
    if (err.status === 404) log('Survey', 'No saved answers yet — fill the survey and save.');
    else showError('Load survey', err);
  }
}
$('btn-reload-survey').onclick = loadSurvey;

$('survey').onsubmit = async (event) => {
  event.preventDefault(); // stop the browser from reloading the page
  try {
    await api('PUT', '/me/preferences', readSurvey());
    alert('Survey saved ✔');
  } catch (err) {
    showError('Save survey', err);
  }
};

// =====================================================================
// 3. FEED
// =====================================================================
$('btn-location').onclick = () => {
  if (!navigator.geolocation) return showError('Location', 'This browser has no geolocation.');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      $('lat').value = pos.coords.latitude.toFixed(6);
      $('lng').value = pos.coords.longitude.toFixed(6);
      log('Location', { lat: $('lat').value, lng: $('lng').value });
    },
    (err) => showError('Location', err.message)
  );
};
$('btn-clear-location').onclick = () => { $('lat').value = ''; $('lng').value = ''; };

$('btn-feed').onclick = async () => {
  const body = {};
  // Send lat/lng exactly as typed (as numbers if they look like numbers),
  // so you can also test what the backend does with bad values.
  if ($('lat').value !== '' || $('lng').value !== '') {
    body.lat = $('lat').value === '' ? undefined : (isNaN($('lat').value) ? $('lat').value : Number($('lat').value));
    body.lng = $('lng').value === '' ? undefined : (isNaN($('lng').value) ? $('lng').value : Number($('lng').value));
  }
  try {
    const feed = await api('POST', '/feed', body);
    renderFeed(feed);
  } catch (err) {
    $('feed').textContent = `ERROR: ${JSON.stringify(err.body ?? err.message)}`;
    showError('Feed', err);
  }
};

function renderFeed(feed) {
  const o = feed.origin;
  $('feed-summary').textContent =
    `${feed.count} place(s). Distances measured from ` +
    (o.source === 'device' ? `your location (${o.lat}, ${o.lng})` : `the centre of ${o.area} (${o.lat}, ${o.lng})`);
  $('feed').textContent = '';
  if (feed.count === 0) {
    $('feed').textContent = 'No places match ALL your answers. Try: fewer must-haves (a place needs every one), ' +
      'a bigger budget, "No preference" seating, a bigger group size limit, or ticking more café vibes / foods. ' +
      'Then click Save survey and Show my places again.';
  }
  for (const place of feed.places) $('feed').append(renderPlace(place, o));
}

// Builds one place "post". textContent (not innerHTML) is used for data
// from the API so a caption or review can never inject HTML.
function renderPlace(place, origin) {
  const box = document.createElement('div');
  box.append(document.createElement('hr'));

  const h = document.createElement('h3');
  h.textContent = `${place.name}  (${place.kind}, ${place.area})`;
  box.append(h);

  if (place.logo_url) {
    const logo = new Image(60, 60);
    logo.src = place.logo_url; logo.alt = 'logo';
    box.append(logo);
  }

  const info = document.createElement('pre');
  info.textContent =
    `Caption:   ${place.caption}\n` +
    `Price:     ${place.price.min_kd}–${place.price.max_kd} KD\n` +
    `Distance:  ${place.distance_km} km\n` +
    `Seating:   ${place.seating}   Max group: ${place.max_group_size}\n` +
    `Tags:      ${place.tags.join(', ')}\n` +
    `Features:  ${place.features.join(', ')}\n` +
    `Reviews:   ${place.reviews_count}\n` +
    `id:        ${place.id}`;
  box.append(info);

  // Photos as plain images
  const photos = document.createElement('p');
  for (const url of place.photos) {
    const img = new Image(150, 150);
    img.src = url; img.alt = 'photo';
    photos.append(img, ' ');
  }
  box.append(photos);

  // Like / Unlike
  const likeLine = document.createElement('p');
  const likeText = document.createElement('span');
  const likeBtn = document.createElement('button');
  let liked = place.liked_by_me;
  const paintLikes = (count) => {
    likeText.textContent = `❤ ${count} like(s) — ${liked ? 'you like this' : 'you have not liked this'}  `;
    likeBtn.textContent = liked ? 'Unlike (DELETE /like)' : 'Like (POST /like)';
  };
  paintLikes(place.likes_count);
  likeBtn.onclick = async () => {
    try {
      const r = await api(liked ? 'DELETE' : 'POST', `/places/${place.id}/like`);
      liked = r.liked_by_me;
      paintLikes(r.likes_count);
    } catch (err) { showError('Like', err); }
  };
  likeLine.append(likeText, likeBtn);
  box.append(likeLine);

  // Reviews
  const reviewsTitle = document.createElement('b');
  reviewsTitle.textContent = 'Reviews:';
  const reviewsList = document.createElement('ul');
  const loadReviews = async () => {
    try {
      const r = await api('GET', `/places/${place.id}/reviews`);
      reviewsList.textContent = '';
      if (r.reviews.length === 0) reviewsList.textContent = '(no reviews yet)';
      for (const rev of r.reviews) {
        const li = document.createElement('li');
        li.textContent = `${rev.author.name || 'someone'}${rev.is_mine ? ' (you)' : ''} · ` +
          `${new Date(rev.created_at).toLocaleString()}: ${rev.text}`;
        reviewsList.append(li);
      }
    } catch (err) { showError('Load reviews', err); }
  };
  const reviewBox = document.createElement('textarea');
  reviewBox.rows = 2; reviewBox.cols = 50; reviewBox.placeholder = 'Write a review…';
  const reviewBtn = document.createElement('button');
  reviewBtn.textContent = 'Add review (POST /reviews)';
  reviewBtn.onclick = async () => {
    try {
      await api('POST', `/places/${place.id}/reviews`, { text: reviewBox.value });
      reviewBox.value = '';
      loadReviews();
    } catch (err) { showError('Add review', err); }
  };
  box.append(reviewsTitle, reviewsList, reviewBox, document.createElement('br'), reviewBtn);
  loadReviews();

  // Map: you + the place (Leaflet + OpenStreetMap tiles)
  const mapDiv = document.createElement('div');
  mapDiv.style.height = '250px'; // a map needs a height to show at all
  mapDiv.style.maxWidth = '500px';
  box.append(document.createElement('p'), mapDiv);
  setTimeout(() => {
    const map = L.map(mapDiv);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    const placeMarker = L.marker([place.lat, place.lng]).addTo(map).bindPopup(place.name);
    const me = L.circleMarker([origin.lat, origin.lng], { radius: 8 }).addTo(map)
      .bindPopup(origin.source === 'device' ? 'You' : `Centre of ${origin.area}`);
    map.fitBounds(L.featureGroup([placeMarker, me]).getBounds(), { padding: [30, 30], maxZoom: 15 });
  }, 0);

  return box;
}
