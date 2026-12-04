// Creates Supabase clients (a "client" = an object that talks to Supabase).
//
// We use the PUBLIC (anon) key + the user's own login token for every
// request. That means the database sees the request as coming from that
// user, and the Row Level Security rules apply automatically.
// The backend never uses the secret key to serve users.

const { createClient } = require('@supabase/supabase-js');
const config = require('./config');

const noSessionStorage = { persistSession: false, autoRefreshToken: false };

// A client with no user attached. Used only to check login tokens.
const publicClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
  auth: noSessionStorage,
});

// A client that acts AS the logged-in user (their token is sent along).
function clientForUser(accessToken) {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: noSessionStorage,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

module.exports = { publicClient, clientForUser };
