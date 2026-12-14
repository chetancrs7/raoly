# Cloudflare Tunnel: setup checklist

Public HTTPS for the production stack (`docker-compose.prod.yml`). The tunnel is set up once
in the Cloudflare dashboard, by hand; nothing here creates it. Redo these steps after losing
the token, the account or the VM.

```text
Browser ──https──▶ Cloudflare edge (certificate, DDoS protection)
                     │  outbound-only tunnel, opened by the VM
                     ▼
                   cloudflared ──http──▶ caddy:80 ─┬─▶ api:3001  (/api/*, /health, /google/callback)
                   (compose network, no ports)     └─▶ web:3000  (everything else)
```

The tunnel points at **Caddy**, not at `web` or `api`: Caddy keeps routing as in Branch 58.
Pointed at `web:3000`, every API call would 404.

## Before you start

- **A domain with its DNS on Cloudflare** (the free plan is enough). No domain yet? A
  `.xyz` or similar costs a dollar or two a year (Cloudflare Registrar, Porkbun, Namecheap).
  `trycloudflare.com` quick tunnels won't do: the URL changes on every start and Google
  OAuth won't accept it.
  1. [dash.cloudflare.com](https://dash.cloudflare.com/) → **Add a domain** → Free plan.
  2. At your registrar, replace the domain's nameservers with the two Cloudflare shows.
  3. Wait until Cloudflare says the domain is active (minutes, at most a day).
- **Zero Trust** enabled on the account (free; the dashboard asks for a team name the first
  time).
- **Branch 58 deployed** on the VM and working through the SSH tunnel.

## 1. Create the tunnel

1. Cloudflare dashboard → **Zero Trust → Networks → Tunnels** → **Create a tunnel** →
   **Cloudflared**.
2. Name it, e.g. `pm-platform-prod`.
3. **Copy the token**: the long `eyJ…` string after `--token` in any of the install commands.
   Skip installing a connector: cloudflared runs in the compose stack.
4. **Public hostname** → add one:
   - Subdomain: `app` (or blank for the bare domain)
   - Domain: yours
   - Path: blank
   - Service: type `HTTP`, URL `caddy:80`
5. **Save**. Cloudflare creates the DNS record (a CNAME to `<tunnel-id>.cfargotunnel.com`)
   and the HTTPS certificate on its own.

Check from your laptop: `dig app.your-domain.com` answers with Cloudflare addresses (the
CNAME is proxied, so you see Cloudflare's IPs, not the tunnel name).

## 2. Google OAuth

Google Cloud Console → **APIs & Services → Credentials** → the app's OAuth client. Add,
next to the `localhost` entries (keep those for `pnpm dev`):

- Authorized JavaScript origins: `https://app.your-domain.com`
- Authorized redirect URIs:
  - `https://app.your-domain.com/api/auth/callback/google` (sign-in)
  - `https://app.your-domain.com/google/callback` (connecting Google services)

Do this before deploying: without it, sign-in fails with `redirect_uri_mismatch`.

## 3. `secrets.env` on the VM

```bash
cd /opt/pm-platform
nano secrets.env
```

```bash
CLOUDFLARE_TUNNEL_TOKEN=eyJ...
PUBLIC_HOSTNAME=app.your-domain.com

BETTER_AUTH_URL=https://app.your-domain.com
WEB_URL=https://app.your-domain.com
CORS_ORIGIN=https://app.your-domain.com
NEXT_PUBLIC_API_URL=
```

`https://`, no trailing slash, the same hostname everywhere. The file stays `chmod 600`.

The token reaches cloudflared as a file (`/run/secrets/tunnel_token`), not as an environment
variable or a command-line argument, so `docker inspect` and `ps` don't show it.

## 4. Deploy

```bash
git pull && ./scripts/deploy.sh
```

The smoke test at the end now runs against `https://$PUBLIC_HOSTNAME`: its first line,
`public health check (via Cloudflare)`, means the whole chain works (Cloudflare → tunnel →
cloudflared → Caddy → API).

## 5. Check

- `https://app.your-domain.com` opens the login page, from any network (try your phone off
  Wi-Fi).
- Sign in with Google: the consent screen names your domain; you land on the dashboard.
- Create a project and a task, log time.
- `docker compose --env-file secrets.env -f docker-compose.prod.yml ps`: `cloudflared` is
  `healthy`.
- `… logs cloudflared` shows `Registered tunnel connection` (normally four: two data
  centres, two connections each) and no reconnect loop.

**After this, sign in through the domain only.** The SSH tunnel (`http://localhost:8080`)
still reaches Caddy, but sign-in there fails: BetterAuth only trusts the `https://` origin,
and its cookies become HTTPS-only.

## Firewall

Nothing to open. cloudflared connects **out** to Cloudflare on port 7844 (QUIC, falling back
to HTTP/2 over TCP). In the Oracle Cloud console (**Networking → Virtual cloud networks → the
VCN → Security lists**), the only ingress rule should be TCP 22 (SSH). No 80, 443 or 8080.

From another machine, `nmap -Pn <vm-public-ip>` should show only 22 open. On the VM,
`ss -tnp | grep 7844` shows cloudflared's outbound connections (run as root to see the
process name); `ss -tlnp` shows no listener but SSH and `127.0.0.1:8080`.

## Recreating the tunnel

If the token leaks or the tunnel is deleted:

1. Zero Trust → Networks → Tunnels: delete the old tunnel (this also invalidates its token).
2. Create a new one (step 1) with the same public hostname; remove the old DNS record first
   if Cloudflare says it exists.
3. Put the new token in `secrets.env` and run `./scripts/deploy.sh`.

To update cloudflared itself: `docker compose --env-file secrets.env -f docker-compose.prod.yml pull cloudflared`, then deploy. Compose doesn't pull `:latest` again by itself.

## Troubleshooting

- **Cloudflare error 1033**: cloudflared isn't connected. `… logs cloudflared`. `Provided
Tunnel token is not valid` means the token in `secrets.env` is wrong or incomplete;
  otherwise outbound traffic is blocked or the tunnel was deleted.
- **502 Bad Gateway from Cloudflare**: the tunnel is up but can't reach its service. The
  public hostname's URL must be `http://caddy:80` (not `localhost:8080`: that's the VM, not
  the container). Then `… logs caddy`.
- **Sign-in fails with "Invalid origin" (403), or you land back on the login page**:
  `BETTER_AUTH_URL`, `WEB_URL` or `CORS_ORIGIN` still say `http://localhost:8080`, or differ
  from the address in the browser. Fix `secrets.env`, redeploy.
- **`redirect_uri_mismatch` from Google**: step 2.
- **cloudflared `unhealthy`**: its `/ready` check failed three times in a row; compose
  restarts it (`restart: unless-stopped` covers crashes). `… logs cloudflared`.

## Cloudflare Access (optional, not set up)

Access puts a Cloudflare sign-in in front of the whole app, so strangers never even see the
login page. For a single-user app with its own Google sign-in it means signing in twice, so
it's left off. To add it later (free for up to 50 users):

1. Zero Trust → Access → Applications → **Add an application** → Self-hosted.
2. Domain: `app.your-domain.com`.
3. Policy: Allow, Include → Emails → your address.

Google's OAuth callbacks come back through the browser, so they pass Access once you're
signed in to it. If the smoke test starts failing after adding Access, that's why: it can't
sign in to Access.

## Trade-offs

- Cloudflare terminates HTTPS at its edge, so it can see the traffic before it enters the
  tunnel. Fine for your own tasks and time entries; nothing here is payment data.
- Request bodies are capped at 100 MB on the free plan. The app has no uploads (Drive files
  are attached by reference).
- No uptime guarantee: when Cloudflare restarts an edge server, cloudflared reconnects on
  its own within seconds.
