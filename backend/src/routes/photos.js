// GET /photos/places/<PLACE_ID>/photos/<PHOTO_ID>?maxWidthPx=800
//
// The image proxy: the browser asks US for the photo, we ask Google (with
// our secret key) and pass the image bytes back. The key never leaves the server.
//
// Why no login here? <img src="..."> tags can't send an Authorization header.
// To stop strangers using our Google key for ANY photo, we only serve photo
// names that exist in our own database (photo_name_known(), migration 4).

const express = require('express');
const config = require('../config');
const { publicClient } = require('../supabase');
const { HttpError, fromSupabase } = require('../errors');
const { photoMediaUrl } = require('../google');

const router = express.Router();

const NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
const DEFAULT_WIDTH = 800;   // good for phone screens
const MAX_WIDTH = 1600;      // Google allows up to 4800; we cap it to save data

// Express 5: "*name" matches the rest of the path, split into segments.
router.get('/*name', async (req, res) => {
  const name = [].concat(req.params.name).join('/');
  if (!NAME_RE.test(name)) {
    throw new HttpError(400, 'VALIDATION_ERROR',
      'Photo path must look like places/<placeId>/photos/<photoId>.');
  }

  let width = DEFAULT_WIDTH;
  if (req.query.maxWidthPx !== undefined) {
    width = Number(req.query.maxWidthPx);
    if (!Number.isInteger(width) || width < 50 || width > MAX_WIDTH) {
      throw new HttpError(400, 'VALIDATION_ERROR', `maxWidthPx must be a whole number from 50 to ${MAX_WIDTH}.`);
    }
  }

  const { data: known, error } = await publicClient.rpc('photo_name_known', { p_name: name });
  if (error) throw fromSupabase(error);
  if (!known) throw new HttpError(404, 'PHOTO_NOT_FOUND', 'This photo is not in our database.');

  if (!config.googlePlacesApiKey) {
    throw new HttpError(503, 'GOOGLE_NOT_CONFIGURED', 'GOOGLE_PLACES_API_KEY is not set on the server.');
  }

  const google = await fetch(photoMediaUrl(config.googlePlacesApiKey, name, width));
  if (!google.ok) {
    if (google.status === 400 || google.status === 404) {
      throw new HttpError(404, 'PHOTO_EXPIRED',
        'Google no longer knows this photo name. Run "npm run photos:refresh" in backend/.');
    }
    throw new HttpError(502, 'GOOGLE_ERROR', `Google photo request failed (HTTP ${google.status}).`);
  }

  res.set('Content-Type', google.headers.get('content-type') || 'image/jpeg');
  // Let the browser reuse the image for an hour instead of asking again.
  res.set('Cache-Control', 'public, max-age=3600');
  res.send(Buffer.from(await google.arrayBuffer()));
});

module.exports = router;
