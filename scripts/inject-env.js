// scripts/inject-env.js
//
// Runs at Vercel build time. Replaces %%SUPABASE_URL%% and %%SUPABASE_ANON_KEY%%
// in index.html with values from env vars. This is how the static frontend
// gets its config without exposing it in the repo.

const fs = require('fs');
const path = require('path');

const HTML_PATH = path.join(__dirname, '..', 'index.html');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://hjrvpefnkcfmeqwnvhtr.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';

if (!SUPABASE_ANON_KEY) {
  console.error('FATAL: SUPABASE_ANON_KEY env var is missing. Set it in Vercel project settings.');
  process.exit(1);
}

let html = fs.readFileSync(HTML_PATH, 'utf8');
html = html.replaceAll('%%SUPABASE_URL%%', SUPABASE_URL);
html = html.replaceAll('%%SUPABASE_ANON_KEY%%', SUPABASE_ANON_KEY);
fs.writeFileSync(HTML_PATH, html);

console.log(`✓ Injected SUPABASE_URL=${SUPABASE_URL} into index.html`);
console.log(`✓ Injected SUPABASE_ANON_KEY (${SUPABASE_ANON_KEY.length} chars) into index.html`);
