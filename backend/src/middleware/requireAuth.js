// Middleware = a function that runs BEFORE the route handler.
// This one makes sure the request comes from a logged-in user.
//
// The frontend sends:   Authorization: Bearer <access_token>
// (the access token is a JWT that Supabase Auth gives you when you log in)
//
// If the token is valid we attach:
//   req.user  -> { id, email }
//   req.db    -> a Supabase client that acts as this user (RLS applies)

const { publicClient, clientForUser } = require('../supabase');
const { HttpError } = require('../errors');

async function requireAuth(req, res, next) {
  const header = req.get('Authorization') || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'UNAUTHORIZED',
      'You must be logged in. Send the header "Authorization: Bearer <access_token>".');
  }

  // Ask Supabase Auth: "is this token real, and who does it belong to?"
  const { data, error } = await publicClient.auth.getUser(token);
  if (error || !data?.user) {
    throw new HttpError(401, 'INVALID_TOKEN',
      'Your login token is invalid or expired. Please log in again.');
  }

  req.user = { id: data.user.id, email: data.user.email };
  req.db = clientForUser(token);
  next();
}

module.exports = requireAuth;
