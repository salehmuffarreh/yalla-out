// Runs AFTER requireAuth. Lets the request through only if the logged-in
// user has profiles.is_admin = true. (The database also checks this in its
// RLS rules, so even a bug here can't let a normal user change photos.)

const { HttpError, fromSupabase } = require('../errors');

async function requireAdmin(req, res, next) {
  const { data, error } = await req.db.rpc('is_admin');
  if (error) throw fromSupabase(error);
  if (data !== true) throw new HttpError(403, 'FORBIDDEN', 'Admins only.');
  next();
}

module.exports = requireAdmin;
