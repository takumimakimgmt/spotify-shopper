# Env Contract (Frontend)

## Keys (Vercel)

- `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` are server-only. The same-origin GET /api/playlist reads Spotify directly. Missing credentials return 503. GET /api/health checks the web process only.

- NEXT_PUBLIC_BEATPORT_A_AID: Beatport affiliate ID (`a_aid`, public).
  Set the actual ID in `.env.local` and the hosting environment, then rebuild/redeploy.
  When configured, this ID replaces existing `a_aid` values on Beatport links,
  including links restored from Buy Later. Without it, no ID is added.

## Forbidden

- Committing any .env except .env.example (dummy only)
