// /api/poll
//
// Vercel Cron handler — called every minute via the schedule in vercel.json.
// Forwards the cron trigger to the Supabase edge function `system-status-poll`
// with the bearer token. Returns the edge function's response verbatim.
//
// Vercel automatically adds `Authorization: Bearer ${CRON_SECRET}` to scheduled
// invocations. We verify that header before calling Supabase, so a public hit
// to /api/poll without the secret gets rejected (defense in depth).
//
// Required Vercel env vars (all 3 must be set on the project, Production scope):
//   - CRON_SECRET            (auto-managed by Vercel when you save a cron)
//   - STATUS_POLL_SECRET     (same value as the Supabase Vault entry; read once
//                            and paste — see README for the SQL to extract it)
//   - SUPABASE_FUNCTION_URL  (e.g. https://hjrvpefnkcfmeqwnvhtr.supabase.co/functions/v1/system-status-poll)

export default async function handler(req, res) {
  // Only accept POSTs (cron) and GETs (manual debug from same origin)
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  const pollSecret = process.env.STATUS_POLL_SECRET;
  const fnUrl = process.env.SUPABASE_FUNCTION_URL;

  if (!cronSecret || !pollSecret || !fnUrl) {
    return res.status(500).json({
      error: 'Missing env vars',
      missing: {
        CRON_SECRET: !cronSecret,
        STATUS_POLL_SECRET: !pollSecret,
        SUPABASE_FUNCTION_URL: !fnUrl,
      },
    });
  }

  const auth = req.headers['authorization'] ?? '';
  if (auth !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const r = await fetch(fnUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${pollSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ source: 'vercel_cron', at: new Date().toISOString() }),
    });
    const body = await r.json().catch(() => ({}));
    return res.status(r.status).json(body);
  } catch (e) {
    return res.status(502).json({ error: 'Forward failed', message: e.message });
  }
}
