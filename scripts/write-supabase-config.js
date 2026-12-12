/* Build-time generator for public Supabase browser config.
   Reads SUPABASE_URL + SUPABASE_ANON_KEY (also accepts PUBLIC_/VITE_ variants)
   and writes supabase-config.js at the site root. Runs on Vercel `buildCommand`.
   Anon key is safe for browser delivery; never put SUPABASE_SERVICE_ROLE_KEY here. */
'use strict';

const fs = require('fs');
const path = require('path');

function pick(...names) {
    for (const n of names) {
        if (process.env[n]) return process.env[n];
    }
    return '';
}

const url = pick('SUPABASE_URL', 'PUBLIC_SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
const anon = pick(
    'SUPABASE_ANON_KEY',
    'PUBLIC_SUPABASE_ANON_KEY',
    'VITE_SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
);

const out = [
    'window.SUPABASE_URL = ' + JSON.stringify(url) + ';',
    'window.SUPABASE_ANON_KEY = ' + JSON.stringify(anon) + ';',
    ''
].join('\n');

const target = path.join(process.cwd(), 'supabase-config.js');
fs.writeFileSync(target, out);
console.log('[supabase-config] wrote ' + target + ' (url=' + (url ? 'set' : 'empty') + ', anon=' + (anon ? 'set' : 'empty') + ')');
