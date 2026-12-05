// Builds the Express app (but does not start listening — server.js does that).
// Keeping them apart lets the tests start the app on a random port.

const path = require('path');
const express = require('express');
const config = require('./config');
const requireAuth = require('./middleware/requireAuth');
const { errorHandler, HttpError } = require('./errors');
const preferences = require('./routes/preferences');
const feedRouter = require('./routes/feed');
const placesRouter = require('./routes/places');
const photosRouter = require('./routes/photos');
const adminRouter = require('./routes/admin');
const requireAdmin = require('./middleware/requireAdmin');

const app = express();

// Parse JSON request bodies (max 100kb) into req.body.
app.use(express.json({ limit: '100kb' }));

// Allow the friend's React dev server (another port) to call this API.
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---------- Public (no login needed) ----------
app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// The plain test website. config.js gives it the PUBLIC Supabase URL + anon key
// (these are safe in a browser; never the secret key).
app.get('/test/config.js', (req, res) => {
  res.type('application/javascript').send(
    `window.YALLA_CONFIG = ${JSON.stringify({
      supabaseUrl: config.supabaseUrl,
      supabaseAnonKey: config.supabaseAnonKey,
    })};`
  );
});
app.use('/test', express.static(path.join(__dirname, '..', '..', 'test-ui')));

// Google photo proxy. Public because <img> tags can't send a login token;
// it only serves photos that are in our database (see routes/photos.js).
app.use('/photos', photosRouter);

// ---------- Everything below requires login ----------
app.use('/me/preferences', requireAuth, preferences.router);
app.use('/feed', requireAuth, feedRouter);
app.use('/places', requireAuth, placesRouter);

// ---------- Admins only (profiles.is_admin = true) ----------
app.use('/admin', requireAuth, requireAdmin, adminRouter);

// Unknown URL -> 404 in the same error format.
app.use((req, res, next) => {
  next(new HttpError(404, 'NOT_FOUND', `No endpoint ${req.method} ${req.path}`));
});

app.use(errorHandler);

module.exports = app;
