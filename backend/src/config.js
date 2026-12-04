// Loads settings from backend/.env into process.env and checks they exist.
// Every other file imports `config` from here instead of reading process.env.

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing ${name} in backend/.env — copy .env.example to .env and fill it in.`
    );
  }
  return value;
}

const config = {
  port: Number(process.env.PORT) || 3000,
  supabaseUrl: required('SUPABASE_URL'),
  supabaseAnonKey: required('SUPABASE_ANON_KEY'),
  // Only the automated tests need this one, so it is optional here.
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || null,
};

module.exports = config;
