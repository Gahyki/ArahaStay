# Deploy: Vercel Hobby and Neon Free

Every step runs in a terminal. The commands were checked against the `--help` output of Vercel CLI 69.11.1 and `neonctl` 9.26.0 (run without logging in) and against vercel.com and neon.com docs in December 2026. One project setting has no CLI flag; the step says so.

What you get: a Neon project in Singapore with a `main` branch (Production) and a `preview` branch (Preview), a Vercel project whose functions run in Singapore, a job every 15 minutes, and no admin pages, payment force switch or short holds on any deployment.

## 0. Before you start

- Node 24, `openssl`, and a fresh clone of this repo with no `.env` in it.
- A Vercel account (Hobby) and a Neon account (Free).
- The Vercel CLI ships a native binary that needs glibc 2.28 or newer. On an older Linux, run it in a container such as `node:24-bookworm-slim`.

```sh
git clone https://github.com/Gahyki/ArahaStay.git && cd ArahaStay
npm ci
```

## 1. Log in

```sh
npx vercel@latest login
npx neonctl@latest login        # `neon login`; opens a browser
```

Both CLIs also take tokens for scripts: `vercel --token <TOKEN>`, `neonctl --api-key <KEY>` (or `NEON_API_KEY`).

## 2. Create the Neon project near Tokyo

Neon has no Tokyo region. `neonctl projects create --help` lists `aws-us-west-2`, `aws-ap-southeast-1`, `aws-ap-southeast-2`, `aws-eu-central-1`, `aws-us-east-2`, `aws-us-east-1` and `azure-eastus2`; [neon.com/docs/introduction/regions](https://neon.com/docs/introduction/regions) adds London and São Paulo and says Azure regions take no new projects. The closest to Japan, Korea, Taiwan and China is Singapore (`aws-ap-southeast-1`).

```sh
npx neonctl@latest projects create --name arahastay --region-id aws-ap-southeast-1 --pg-version 17 --no-secrets
npx neonctl@latest projects list                      # note the project id
export NEON_PROJECT_ID=<project id>                   # neonctl reads it for --project-id
npx neonctl@latest branches create --name preview     # while main is still empty
```

Create `preview` now, before real bookings exist: a branch is a copy of its parent, so a preview branch made later from `main` would copy guests' names, emails and phones into Preview.

Free plan limits ([plans](https://neon.com/docs/introduction/plans)): 1 GB of storage per branch, 100 CU-hours a month per project, 10 branches. A compute suspends after 5 minutes idle, and Free cannot turn that off, so the first request after a quiet spell waits for it to start.

## 3. Pooled and direct connection strings

```sh
npx neonctl@latest connection-string main --pooled --ssl verify-full   # the app (DATABASE_URL on Vercel)
npx neonctl@latest connection-string main --ssl verify-full            # migrations and the seed
```

- **Pooled** (the host name has `-pooler`): PgBouncer in transaction mode, up to 10,000 client connections. Serverless functions open many short connections, so the app always uses it. TheHotel only takes transaction-scoped advisory locks and keeps no session state, which transaction pooling allows.
- **Direct**: one Postgres session. Neon's docs send schema migrations, dumps and session-level work here, so migrations and the seed use it.
- `--ssl verify-full` checks the server's certificate and host name, which Neon recommends; `pg` treats the default `require` as `verify-full` anyway and warns about it.

Treat both strings as secrets: they contain the role's password. Never paste them into an issue, a commit or a chat.

## 4. Migrate and seed from the terminal

Migrations never run in the Vercel build: a Preview build would otherwise change the database it points at, and a failed build would leave a half-migrated one. Run them from a trusted machine before deploying a TheHotel pin that adds migrations.

```sh
for branch in main preview; do
  DATABASE_URL="$(npx neonctl@latest connection-string "$branch" --ssl verify-full)" npm run db:migrate
  DATABASE_URL="$(npx neonctl@latest connection-string "$branch" --ssl verify-full)" npm run db:verify
done
DATABASE_URL="$(npx neonctl@latest connection-string preview --ssl verify-full)" npm run seed
```

`npm run seed` writes the demo: three properties, SAMPLE reviews and fixture bookings with `example.com` guests, and refuses a database that is not empty. Seed `main` the same way only for a demo; before a real launch, load the real properties and verified reviews instead.

## 5. Link the Vercel project

```sh
npx vercel@latest project create arahastay
npx vercel@latest link --project arahastay           # writes .vercel/ (ignored by git)
npx vercel@latest project protection status          # Preview should be behind Vercel Authentication
# if it is not: npx vercel@latest project protection enable arahastay --vercel-authentication --deployment-type preview
```

- Node: `package.json` sets `engines.node` to `24.x`, which overrides the project's default (26.x on new projects).
- Function region: `vercel.json` sets `"regions": ["sin1"]` (Singapore), next to the database. Hobby runs functions in a single region. Tokyo (`hnd1`) is closer to Japanese guests, but a page makes several database round trips, and each would cross Tokyo–Singapore; with both in Singapore a guest pays that distance once per request.
- **No CLI for this one:** in the dashboard, Project → Settings → Environment Variables, make sure **Enable access to System Environment Variables** is checked. It sets `VERCEL=1` at build and runtime, and the app depends on it: with `VERCEL` set it reads the client IP from `x-real-ip` (Vercel overwrites `X-Forwarded-For` and `X-Real-IP`, so clients cannot spoof them), turns the per-client hold cap on, and closes admin, the payment force switch and short holds for good.

## 6. Environment variables, per environment

Production and Preview get their own database branch and their own secrets. `printf %s` keeps a trailing newline out of the values (a newline in `CRON_SECRET` fails the build with `INVALID_CRON_SECRET`).

```sh
add() { printf %s "$3" | npx vercel@latest env add "$1" --environment "$2" ${4:+--sensitive}; }

for target in production preview; do
  branch=$([ "$target" = production ] && echo main || echo preview)
  add DATABASE_URL "$target" "$(npx neonctl@latest connection-string "$branch" --pooled --ssl verify-full)" secret
  add HOTEL_CLIENT_KEY_SECRET "$target" "$(openssl rand -hex 32)" secret
  add CRON_SECRET "$target" "$(openssl rand -hex 24)" secret
  add MAIL_TRANSPORT "$target" log
  add MAIL_FROM "$target" "Araha Stay <bookings@your-domain.example>"
done
npx vercel@latest env list --environment production   # check what is set
```

| Variable                               | Value                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`                         | The branch's **pooled** string                                                 |
| `HOTEL_CLIENT_KEY_SECRET`              | 32 or more random characters; without it the build and every request fail      |
| `CRON_SECRET`                          | 16 or more random characters; Vercel sends it to `/api/jobs`                   |
| `MAIL_TRANSPORT`                       | `log` (also the default when `VERCEL` is set): kind, locale and reference only |
| `MAIL_FROM`                            | The sender address                                                             |
| `MAP_TILE_URL`, `MAP_TILE_ATTRIBUTION` | Optional: another tile provider (OpenStreetMap allows light use only)          |

Never set these in Production or Preview: `MOCK_PAYMENT_CONTROLS`, `ADMIN_LOCAL_ACCESS`, `HOTEL_HOLD_MINUTES`, `MAIL_DIR`, `SEED_TODAY`. They are local and E2E controls, and the code also refuses them whenever `VERCEL` is set: the admin guard closes, the force switch is ignored and holds keep TheHotel's length (`e2e/admin/vercel.spec.ts` runs a server with `VERCEL=1` and all of them set to prove it).

A changed variable reaches only deployments built after the change: redeploy.

## 7. Deploy

### SHA-256 repositories and Vercel's Git integration

This repo uses Git's SHA-256 object format. Vercel's docs say nothing about SHA-256 repositories. A Vercel Community thread from June 2026 ("Support Git SHA-256 object format repositories in Git integrations (clone step fails)") reports a GitLab SHA-256 repo failing at "There was a permanent problem cloning the repo"; the accepted answer is a workaround (move to a SHA-1 repository) and no support was announced. Whether a GitHub SHA-256 repo clones is not documented: treat it as unsupported unless a test deployment proves otherwise. `vercel git connect https://github.com/Gahyki/ArahaStay.git` is how you would try.

### From a local clone (works either way)

`vercel deploy` uploads the clone's files, not its Git history; Vercel installs the dependencies and runs `next build`. `.vercelignore` keeps any `.env` out of the upload, since Vercel's default ignore list skips the `*.local` env files but not `.env`.

```sh
git status --short                                              # nothing local you don't mean to ship
npx vercel@latest deploy --verify-path /api/hotel/health        # Preview
npx vercel@latest deploy --prod --verify-path /api/hotel/health # Production
```

The install on Vercel fetches TheHotel from GitHub at the commit pinned in `package-lock.json`; that worked on a clean clone here but has not been tried on Vercel's build image, so watch the first build's log (`vercel inspect <deployment url> --logs`).

## 8. Jobs: the schedule and `after()`

- After each booking write, the API route calls `after(() => settleBooking(id))`: it settles pending payments and sends that booking's email right after the response. On Vercel, `after()` runs through `waitUntil` within the route's max duration, is best effort and is never retried.
- `vercel.json` declares the Vercel Schedule `hotel-jobs`: `POST /api/jobs` on `*/15 * * * *`, which sweeps expired holds, resolves pending payments and delivers queued emails. Schedules are in beta on all plans. On Hobby the jitter window is always 15 minutes, so a cron schedule can run at most every 15 minutes, and a team can make 5,000 runs a billing period (this schedule makes about 3,000 a month in Production). Path runs carry `Authorization: Bearer <CRON_SECRET>` from the current deployment's environment and an empty body; Vercel never retries them, and the next run picks up what one missed.
- Static schedules start active in Production and inactive on Preview branches. To try one on a branch for a while: `npx vercel@latest schedules enable hotel-jobs --git-branch <branch> --for 2h`.
- Legacy Cron Jobs (`crons`) are not used: on Hobby they run at most once a day.

```sh
npx vercel@latest schedules list
npx vercel@latest schedules invoke hotel-jobs                   # run it now
npx vercel@latest schedules executions list hotel-jobs --since 1h
```

## 9. Verify

```sh
site=https://<your production domain>
curl -s "$site/api/hotel/health"                                # {"data":{"ok":true,"properties":3,...}}
curl -s -o /dev/null -w '%{http_code}\n' "$site/en/admin"       # 404: admin is closed on deployments
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$site/api/jobs"  # 401 without the cron secret
npx vercel@latest logs --environment production --query 'level:error' --since 1h
```

Then book a stay on the Preview deployment in two languages and check that the confirmation page opens, the hold countdown runs and the runtime log shows `email sent: booking_confirmation <locale> <reference>` (the log transport never prints an address, a subject or a body).

## Security notes

- **The Neon endpoint is reachable from the internet.** Anyone who has the connection string can connect from anywhere. It is protected by the role's password and by TLS: Neon rejects connections that do not use SSL/TLS ([connect securely](https://neon.com/docs/connect/connect-securely)). IP Allow, which limits connections to listed addresses, is a Scale plan feature, not part of Free ([IP Allow](https://neon.com/docs/introduction/ip-allow), [plans](https://neon.com/docs/introduction/plans)). Keep the strings in Vercel's environment and your password manager only, and rotate a leaked password with `npx neonctl@latest roles reset-password <role> --branch <branch>`, then update `DATABASE_URL` and redeploy.
- **Preview deployments** are behind Vercel Authentication under Standard Protection (all plans); production domains are public. Password protection is not available on Hobby.
- **Mainland China**: Vercel has no region or point of presence there, and `.vercel.app` domains can be blocked. Serve the site on a custom domain; even then Vercel cannot promise availability in mainland China.
