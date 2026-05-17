# REVRCEL System Status Page

Public status page for `status.revrcel.com`. Renders live health for Health OS portal, marketing site, checkout, both Supabase projects, Vercel deploys, GHL, and PrescribeRx. Brand canon (Playfair Display + Cormorant Garamond + Inter + navy/silver/teal/periwinkle).

## Architecture

```
Vercel cron (every 1 min)
    ↓
/api/poll on this project (verifies CRON_SECRET)
    ↓
POST to system-status-poll edge function on Commerce DB
    (Authorization: Bearer STATUS_POLL_SECRET from Vault)
    ↓
Edge function probes 8 components in parallel
    ↓
INSERTs results into public.status_checks (Commerce DB)
    ↓
Frontend reads via anon REST API:
    /rest/v1/system_status_v1
    /rest/v1/system_incidents_recent_v1
    ↓
index.html renders with brand canon + auto-refreshes every 30s
```

The backend (DB schema, RPC, edge function, Vault entries) is **already live** on the Commerce DB (`hjrvpefnkcfmeqwnvhtr`). This repo is just the frontend + the cron forwarder.

## First-time setup (15 min, one-time)

### 1. Push this repo to GitHub

Create `SaaSyDillon7/revrcel-status` (public, no auto-README — these files replace it).

```bash
cd ~/Projects/revrcel-status
git init
git remote add origin git@github.com:SaaSyDillon7/revrcel-status.git
git add .
git commit -m "feat: initial status page foundation"
git branch -M main
git push -u origin main
```

### 2. Create the Vercel project

- Go to Vercel dashboard → New Project → Import `SaaSyDillon7/revrcel-status`
- Framework preset: **Other** (it's a static page + serverless function)
- Build command: `node scripts/inject-env.js` (already in `vercel.json`)
- Output directory: `.`
- Don't deploy yet — add env vars first.

### 3. Add Vercel env vars (Production scope)

In project Settings → Environment Variables, add these 3:

| Name | Value | Notes |
|---|---|---|
| `SUPABASE_URL` | `https://hjrvpefnkcfmeqwnvhtr.supabase.co` | Commerce DB |
| `SUPABASE_ANON_KEY` | _from Supabase dashboard_ | Commerce DB → API → anon key |
| `STATUS_POLL_SECRET` | _from Vault — see SQL below_ | Same value as the Supabase Vault entry |
| `SUPABASE_FUNCTION_URL` | `https://hjrvpefnkcfmeqwnvhtr.supabase.co/functions/v1/system-status-poll` | |

To extract `STATUS_POLL_SECRET` from Vault, run this SQL in the Supabase SQL editor (Commerce DB):

```sql
select decrypted_secret
from vault.decrypted_secrets
where name = 'STATUS_POLL_SECRET';
```

Copy the value, paste it into the Vercel `STATUS_POLL_SECRET` env var.

`CRON_SECRET` is auto-managed by Vercel — you don't add it manually. It appears once you save the cron (the next step).

### 4. Deploy + verify cron

- Click Deploy. Build runs `scripts/inject-env.js`, which substitutes the anon key + URL into `index.html`. Static deploy + the `/api/poll` serverless function go live.
- Vercel detects `crons` in `vercel.json` and offers to enable it — click Enable. This generates `CRON_SECRET` automatically.
- Wait 1 minute. Check `Deployments → Logs → Cron` — you should see `/api/poll` returning HTTP 200 with the probe results.
- Visit the deployment URL. You should see the brand-canon status page with 7 components operational + 1 (`vercel_deploy`) unknown.

### 5. Custom subdomain (status.revrcel.com)

In GoDaddy DNS for `revrcel.com`, add:

```
Type:   CNAME
Host:   status
Value:  cname.vercel-dns.com
TTL:    3600
```

Verify with `dig status.revrcel.com CNAME +short` (expect `cname.vercel-dns.com.`).

Then in Vercel → Settings → Domains → Add `status.revrcel.com`. SSL provisions automatically (1–5 min). Once "Valid", the page is live at `https://status.revrcel.com`.

### 6. (Optional but recommended) Add VERCEL_API_TOKEN to Commerce Vault

Without this, the `vercel_deploy` component stays "unknown — Configure VERCEL_API_TOKEN in Vault". To enable it:

1. Vercel → Account → Settings → Tokens → Create new token (scope: team `team_YNwcKlCz5zz7yhxBxQDd5sF2`, read-only deployments)
2. Copy the token
3. Supabase Commerce DB → Project Settings → Vault → Add new secret
   - Name: `VERCEL_API_TOKEN`
   - Value: paste the token
4. Within ~1 min the `vercel_deploy` probe will flip to operational

## Posting an incident

When something breaks, post via SQL in the Supabase SQL editor (Commerce DB):

```sql
insert into public.status_incidents (title, body, severity, component_ids, created_by)
values (
  'Brief title shown on status page',
  'Customer-facing explanation. What broke, what we know, what we''re doing, and when to expect an update. Keep it concise.',
  'degraded',
  array['portal','checkout'],
  'dillon'
);
```

Update the incident as you make progress:

```sql
update public.status_incidents
   set resolved_at = now()
 where id = '<incident-uuid>';
```

The page refreshes every 30s; updates appear within a minute.

## Adding components

```sql
insert into public.status_components (id, display_name, description, probe_type, probe_config, sort_order)
values ('new_component', 'New Component', 'What this represents',
        'http_head', jsonb_build_object('url', 'https://example.com'), 90);
```

Probe types: `http_head`, `http_get`, `supabase_select_1`, `vercel_latest_deploy`, `ghl_api`, `stale_invocation`.

## DNS cutover ordering note

If you do this **before** `app.revrcel.com` is pointed, the `portal` probe is configured to hit `https://revrcel-health-os.vercel.app`. After launch DNS cutover, update:

```sql
update public.status_components
   set probe_config = jsonb_build_object('url','https://app.revrcel.com'),
       description  = 'Member portal at app.revrcel.com'
 where id = 'portal';
```

## Troubleshooting

- **"Status unavailable"** → check `SUPABASE_ANON_KEY` in Vercel env vars
- **All "unknown"** → cron isn't firing, check Vercel → Crons → Logs
- **One "unknown"** with "Configure X" → that probe needs a Vault secret
- **Cron returns 401** → `STATUS_POLL_SECRET` mismatch between Vercel + Supabase Vault

---

🤖 Generated by Claude during launch readiness pass.
