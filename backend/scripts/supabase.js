// Small wrapper around the Supabase CLI that reads backend/.env for you,
// so your database password never has to be typed into a command.
//
//   npm run db:link   -> connect this folder to your Supabase project (once)
//   npm run db:push   -> apply new migrations in supabase/migrations/
//   npm run db:seed   -> (re)load the 15 sample places from supabase/seed.sql

const path = require('path');
const { spawnSync } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const backendDir = path.join(__dirname, '..');
const { SUPABASE_PROJECT_REF, SUPABASE_DB_PASSWORD } = process.env;

function need(name, value) {
  if (!value) {
    console.error(`Missing ${name} in backend/.env`);
    process.exit(1);
  }
}

function run(args) {
  console.log(`> supabase ${args.join(' ')}`);
  const result = spawnSync('supabase', args, {
    cwd: backendDir,
    stdio: 'inherit',
    // The CLI reads the password from this environment variable.
    env: { ...process.env, SUPABASE_DB_PASSWORD },
  });
  if (result.error) {
    console.error('Could not run the Supabase CLI. Install it: brew install supabase/tap/supabase');
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status);
}

const command = process.argv[2];

// SUPABASE_DB_PASSWORD is optional: when you're logged in with
// `supabase login`, the CLI can connect through your account instead.
if (command === 'link') {
  need('SUPABASE_PROJECT_REF', SUPABASE_PROJECT_REF);
  run(['link', '--project-ref', SUPABASE_PROJECT_REF]);
} else if (command === 'push') {
  run(['db', 'push', '--linked', '--yes']);
} else if (command === 'seed') {
  run(['db', 'query', '--linked', '-f', 'supabase/seed.sql']);
} else {
  console.log('Usage: node scripts/supabase.js <link|push|seed>');
  process.exit(1);
}
