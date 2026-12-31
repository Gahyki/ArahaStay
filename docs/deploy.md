# Deploy: Vercel Hobby and Neon Free

Every step runs in a terminal. The commands were checked against the `--help` output of Vercel CLI 69.11.1 and `neonctl` 9.26.0 (run without logging in) and against vercel.com and neon.com docs in December 2026. Every command pins those versions: these CLIs get your Vercel and Neon logins, the connection strings and the cron secret. One project setting has no CLI flag; the step says so.

What you get: a Neon project in Singapore with a `main` branch (Production) and a `preview` branch (Preview), each with its own passwords and a runtime role that can only read and write rows; a Vercel project whose functions run in Tokyo; a job every 15 minutes; and no admin pages, payment force switch or short holds on any deployment.

This is a demo deployment. Before a real launch, see [Before a real launch](#before-a-real-launch).

## 0. Before you start

- Node 24, `openssl`, `psql` (the PostgreSQL client), and a fresh clone of this repo with no `.env` in it.
- A Vercel account (Hobby) and a Neon account (Free).
- The Vercel CLI ships a native binary that needs glibc 2.28 or newer. On an older Linux, run it in a container such as `node:24-bookworm-slim`.

```sh
git clone https://github.com/Gahyki/ArahaStay.git && cd ArahaStay
npm ci
```

## 1. Log in

```sh
npx vercel@69.11.1 login
npx neonctl@9.26.0 login        # `neon login`; opens a browser
```

Both CLIs also take tokens for scripts: `vercel --token <TOKEN>`, `neonctl --api-key <KEY>` (or `NEON_API_KEY`).

## 2. Create the Neon project near Tokyo

Neon has no Tokyo region. `neonctl projects create --help` lists `aws-us-west-2`, `aws-ap-southeast-1`, `aws-ap-southeast-2`, `aws-eu-central-1`, `aws-us-east-2`, `aws-us-east-1` and `azure-eastus2`; [neon.com/docs/introduction/regions](https://neon.com/docs/introduction/regions) adds London and São Paulo and says Azure regions take no new projects. The closest to Japan, Korea, Taiwan and China is Singapore (`aws-ap-southeast-1`).

```sh
npx neonctl@9.26.0 projects create --name arahastay --region-id aws-ap-southeast-1 --pg-version 17 --no-secrets
npx neonctl@9.26.0 projects list                      # note the project id
export NEON_PROJECT_ID=<project id>                   # neonctl reads it for --project-id
npx neonctl@9.26.0 branches create --name preview     # while main is still empty
npx neonctl@9.26.0 roles reset-password neondb_owner --branch preview
```

Create `preview` now, before real bookings exist: a branch is a copy of its parent, so a preview branch made later from `main` would copy guests' names, emails and phones into Preview.

A new branch also copies its parent's roles with their passwords ([branches](https://neon.com/docs/manage/branches)). The reset gives Preview's `neondb_owner` a password of its own (it prints it; you don't need to keep it, step 3 reads it back), so a leaked Preview string never opens Production.

Free plan limits ([plans](https://neon.com/docs/introduction/plans)): 1 GB of storage per branch, 100 CU-hours a month per project, 10 branches. A compute suspends after 5 minutes idle, and Free cannot turn that off, so the first request after a quiet spell waits for it to start.

## 3. Roles and connection strings

`neondb_owner`, the project's default role, is a member of `neon_superuser`: it can drop tables and create roles. Keep it for migrations and the seed, on a trusted machine. The site runs as `arahastay_app`, a role made on each branch (so each has its own password) that can only read and write rows:

```sh
for branch in main preview; do
  npx neonctl@9.26.0 roles create --name arahastay_app --access read_write --branch "$branch"
done
```

`--access read_write` grants `SELECT`, `INSERT`, `UPDATE` and `DELETE` on the owner's tables in `public`, now and later. Step 4 adds read access to the contract marker Prisma checks on each connection (without it every connection logs `CONTRACT.SIGNATURE_READ_FAILED`). TheHotel takes only transaction-scoped advisory locks, which need no grant, and uses no sequences.

```sh
npx neonctl@9.26.0 connection-string main --role-name arahastay_app --pooled --ssl verify-full  # the app (DATABASE_URL on Vercel)
npx neonctl@9.26.0 connection-string main --ssl verify-full                                     # migrations and the seed (neondb_owner)
```

- **Pooled** (the host name has `-pooler`): PgBouncer in transaction mode, up to 10,000 client connections. Serverless functions open many short connections, so the app always uses it. TheHotel only takes transaction-scoped advisory locks and keeps no session state, which transaction pooling allows.
- **Direct**: one Postgres session. Neon's docs send schema migrations, dumps and session-level work here, so migrations and the seed use it.
- `--ssl verify-full` checks the server's certificate and host name, which Neon recommends; `pg` treats the default `require` as `verify-full` anyway and warns about it.

Treat every string as a secret: it contains the role's password. Never paste one into an issue, a commit or a chat.

## 4. Migrate and seed from the terminal

Migrations never run in the Vercel build: a Preview build would otherwise change the database it points at, and a failed build would leave a half-migrated one. Run them from a trusted machine before deploying a TheHotel pin that adds migrations.

```sh
for branch in main preview; do
  owner="$(npx neonctl@9.26.0 connection-string "$branch" --ssl verify-full)"
  DATABASE_URL="$owner" npm run db:migrate
  DATABASE_URL="$owner" npm run db:verify
  psql "$owner" -c 'GRANT USAGE ON SCHEMA prisma TO arahastay_app; GRANT SELECT ON prisma.signatures TO arahastay_app;'
done
DATABASE_URL="$(npx neonctl@9.26.0 connection-string preview --ssl verify-full)" npm run seed
```

`npm run seed` writes the demo: the real building with its units and seasonal prices, SAMPLE reviews and fixture bookings with `example.com` guests, and refuses a database that is not empty. Seed `main` the same way only for a demo; for a real launch, load the real inventory and verified reviews instead.

TheHotel's schema starts from one migration (`20261231T1624_init`), so these steps migrate empty branches. A branch migrated under a TheHotel pin from before that is not moved forward: `npm run db:migrate` stops on it (`MIGRATION.SIGNATURE_NOT_IN_GRAPH`), whether it went through the old steps or an earlier initial migration. Drop its tables and Prisma's records (never on a branch with real bookings; the roles stay), run the loop above again, then seed it:

```sh
psql "$(npx neonctl@9.26.0 connection-string preview --ssl verify-full)" -c "DO \$\$ BEGIN EXECUTE (SELECT 'DROP TABLE ' || string_agg(format('public.%I', tablename), ', ') || ' CASCADE' FROM pg_tables WHERE schemaname = 'public'); END \$\$; DROP SCHEMA prisma CASCADE;"
```

If the seed stops partway (a dropped connection), the branch keeps part of the demo and the seed refuses it from then on. Empty every table of that branch (never one with real bookings; the schema and the grants stay), then seed it again:

```sh
psql "$(npx neonctl@9.26.0 connection-string preview --ssl verify-full)" -c "DO \$\$ BEGIN EXECUTE (SELECT 'TRUNCATE ' || string_agg(format('public.%I', tablename), ', ') || ' CASCADE' FROM pg_tables WHERE schemaname = 'public'); END \$\$;"
```

## 5. Link the Vercel project

```sh
npx vercel@69.11.1 project create arahastay
npx vercel@69.11.1 link --project arahastay           # writes .vercel/ (ignored by git)
npx vercel@69.11.1 project protection status          # Preview should be behind Vercel Authentication
# if it is not: npx vercel@69.11.1 project protection enable arahastay --vercel-authentication --deployment-type preview
```

- Node: `package.json` sets `engines.node` to `24.x`, which overrides the project's default (26.x on new projects).
- Function region: `vercel.json` sets `"regions": ["hnd1"]` (Tokyo), the region the owner chose, closest to Japanese guests. Hobby runs functions in a single region. The database is in Singapore, and a page makes several database round trips, each crossing Tokyo–Singapore. `"sin1"` would put the functions next to the database, so a guest crosses that distance once per request instead; measure both before changing it.
- **No CLI for this one:** in the dashboard, Project → Settings → Environment Variables, make sure **Enable access to System Environment Variables** is checked. It sets `VERCEL=1` at build and runtime, and the app depends on it: with `VERCEL` set it reads the client IP from `x-real-ip` (Vercel overwrites `X-Forwarded-For` and `X-Real-IP`, so clients cannot spoof them), turns the per-client hold cap on, and closes admin, the payment force switch and short holds for good. Turning it off also turns off Skew Protection. Step 9 checks that it reached the runtime.

## 6. Environment variables, per environment

Production and Preview get their own database branch and their own secrets. `printf %s` keeps a trailing newline out of the values (a newline in `CRON_SECRET` fails the build with `INVALID_CRON_SECRET`).

```sh
add() { printf %s "$3" | npx vercel@69.11.1 env add "$1" --environment "$2" ${4:+--sensitive}; }

for target in production preview; do
  branch=$([ "$target" = production ] && echo main || echo preview)
  add DATABASE_URL "$target" "$(npx neonctl@9.26.0 connection-string "$branch" --role-name arahastay_app --pooled --ssl verify-full)" secret
  add HOTEL_CLIENT_KEY_SECRET "$target" "$(openssl rand -hex 32)" secret
  add CRON_SECRET "$target" "$(openssl rand -hex 24)" secret
  add MAIL_TRANSPORT "$target" log
  add MAIL_FROM "$target" "Araha Stay <bookings@your-domain.example>"
done
npx vercel@69.11.1 env list --environment production   # check what is set
```

| Variable                               | Value                                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                         | The branch's **pooled** string for `arahastay_app`                                                               |
| `HOTEL_CLIENT_KEY_SECRET`              | Keys the hold cap, cookie and mock payment links: 32+ random characters, not `.env.example`'s; else nothing runs |
| `CRON_SECRET`                          | 16 or more random characters; Vercel sends it to `/api/jobs`                                                     |
| `MAIL_TRANSPORT`                       | `log` (also the default when `VERCEL` is set): sends nothing, see step 9                                         |
| `MAIL_FROM`                            | The sender address                                                                                               |
| `MAP_TILE_URL`, `MAP_TILE_ATTRIBUTION` | Optional: another tile provider (OpenStreetMap allows light use only)                                            |

Never set these in Production or Preview: `MOCK_PAYMENT_CONTROLS`, `ADMIN_LOCAL_ACCESS`, `HOTEL_HOLD_MINUTES`, `MAIL_DIR`, `SEED_TODAY`. They are local and E2E controls. With `VERCEL` set the code refuses the first three (the admin guard closes, the force switch is ignored and holds keep TheHotel's length) and ignores `MAIL_DIR` unless `MAIL_TRANSPORT=file`; `SEED_TODAY` is read only by `npm run seed`. `e2e/admin/vercel.spec.ts` runs a server with `VERCEL=1` and the first four set to prove it.

A changed variable reaches only deployments built after the change: redeploy.

## 7. Deploy

### SHA-256 repositories and Vercel's Git integration

This repo uses Git's SHA-256 object format. Vercel's docs say nothing about SHA-256 repositories. A Vercel Community thread from June 2026 ("Support Git SHA-256 object format repositories in Git integrations (clone step fails)") reports a GitLab SHA-256 repo failing at "There was a permanent problem cloning the repo"; the accepted answer is a workaround (move to a SHA-1 repository) and no support was announced. Whether a GitHub SHA-256 repo clones is not documented: treat it as unsupported unless a test deployment proves otherwise. `vercel git connect https://github.com/Gahyki/ArahaStay.git` is how you would try.

### From a local clone (works either way)

`vercel deploy` uploads the clone's files, not its Git history; Vercel installs the dependencies and runs `next build`. `.vercelignore` keeps any `.env` out of the upload, since Vercel's default ignore list skips the `*.local` env files but not `.env`.

```sh
git status --short                  # nothing local you don't mean to ship
npx vercel@69.11.1 deploy           # Preview
npx vercel@69.11.1 deploy --prod    # Production
```

Leave out `--verify` and `--verify-path`: on a deployment behind Vercel Authentication (every Preview, and a production deployment's own URL), a 401 makes them create the project's Protection Bypass for Automation secret, which every deployment can then read as `VERCEL_AUTOMATION_BYPASS_SECRET` and which opens every protected deployment until revoked. If one was made, revoke it with `npx vercel@69.11.1 project protection disable --protection-bypass --protection-bypass-secret <secret>`. Step 9 checks the deployment instead.

The install on Vercel fetches TheHotel from GitHub at the commit pinned in `package-lock.json`; that worked on a clean clone here but has not been tried on Vercel's build image, so watch the first build's log (`vercel inspect <deployment url> --logs`).

### The property's own photos

They (and the logo) are in `public/photos/site/`, which git ignores ([README, Photos](../README.md#photos)), so they reach Vercel only in an upload from a clone that has them. Vercel CLI 69.11.1 builds its upload list from its own defaults (`.git`, `.next`, `.vercel`, `node_modules`, the `*.local` env files, the `.gitignore` file itself and a few more) and the lines of `.vercelignore` (or `.nowignore`); it never reads the rules in `.gitignore`. That was checked in the CLI's code and by running its own listing (`buildFileTree` from the `@vercel/client` it bundles, which `vercel deploy` calls; the Linux native binary carries the same code) on a clone, offline and without logging in: the list had `next-env.d.ts` (git-ignored) and every file in `public/photos/site/`, and no `.env`.

```sh
ls public/photos/site/manifest.json   # git status never shows the folder: check it is there
npx vercel@69.11.1 deploy
```

- Vercel builds from the uploaded files, so `next build` finds the manifest there and the pages use the photos, served from `public/` like the placeholders.
- Keep `public/photos/site/` out of `.vercelignore` (`src/lib/site-photos/site-photos.test.ts` checks it). A deployment from Git, or a clone without the folder, gets the placeholders and the site's own mark.
- Like any photo on a website, the deployed ones can be downloaded by anyone; so can the logo and `manifest.json`, which holds only what the pages show (sizes, blurs, alt text, captions).

## 8. Jobs: the schedule and `after()`

- After each booking write, the API route calls `after(() => settleBooking(id))`: it settles pending payments and sends that booking's email right after the response. On Vercel, `after()` runs through `waitUntil` within the route's max duration, is best effort and is never retried.
- `vercel.json` declares the Vercel Schedule `hotel-jobs`: `POST /api/jobs` on `*/15 * * * *`, which sweeps expired holds, resolves pending payments and delivers queued emails. Schedules are in beta on all plans. On Hobby the jitter window is always 15 minutes, so a cron schedule can run at most every 15 minutes, and a team can make 5,000 runs a billing period (this schedule makes about 3,000 a month in Production). Path runs carry `Authorization: Bearer <CRON_SECRET>` from the current deployment's environment and an empty body; Vercel never retries them, and the next run picks up what one missed.
- Static schedules start active in Production and inactive everywhere else. Vercel keeps CLI preview deployments' schedules per Vercel user (and the Git branch the deployment reports), not with Git Preview branches: `--git-branch` alone names a branch of a connected repository, which this guide has none of. To try the schedule on your CLI previews for a while, with your Vercel user ID (from your account settings) and the branch you deployed from:

```sh
npx vercel@69.11.1 schedules list --user <user id> --git-branch <branch>   # or --user alone if hotel-jobs is not listed
npx vercel@69.11.1 schedules enable hotel-jobs --user <user id> --git-branch <branch> --for 2h
```

- Legacy Cron Jobs (`crons`) are not used: on Hobby they run at most once a day.

```sh
npx vercel@69.11.1 schedules list
npx vercel@69.11.1 schedules invoke hotel-jobs                   # run it now
npx vercel@69.11.1 schedules executions list hotel-jobs --since 1h
```

## 9. Verify

```sh
site=https://<your production domain>
curl -s "$site/api/hotel/health"                                # {"data":{"ok":true,"properties":1,...,"holdCap":true}} (properties: the buildings listed)
curl -s -o /dev/null -w '%{http_code}\n' "$site/ja/admin"       # 404: admin is closed on deployments
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$site/api/jobs"  # 401 without the cron secret
curl -s -w '%{http_code}\n' "$site/no-such-file.txt" | grep -o '<html lang="ja">\|404$'  # both: the static not-found page
npx vercel@69.11.1 logs --environment production --query 'level:error' --since 1h
```

`holdCap` is `false` when `VERCEL` did not reach the runtime (step 5): the per-client hold cap is then off and nothing else says so. A booking API or health answer of 500 writes `booking API <method> <route> failed: <code or error name>` to the error log (TheHotel's `onError`); `npx vercel@69.11.1 logs requests --query 'httpStatus >= 500'` lists those requests too.

Then book a stay on the Preview deployment in two languages and check that the confirmation page opens, the hold countdown runs and the runtime log shows `email not sent (no mail provider): booking_confirmation <locale> <reference>` (the log transport never prints an address, a subject or a body). The log transport sends nothing, and the site says so to guests ("This demo site sends no emails"). TheHotel still marks each message `sent`, so messages from this demo never go out later, once a real provider is connected.

## Before a real launch

The demo deployment takes no money, sends no email and gives staff no way in. A real launch needs all three, not just content:

- **Payments**: every request uses the mock adapters in `src/payments/` (the card step says the demo charges nothing). Connect a real provider at each `// TODO: integrate real <provider> call`, so bookings are paid before they are confirmed.
- **Email**: connect a mail provider at the `// TODO: integrate real email provider` in `src/email/transport.ts`, and set `MAIL_TRANSPORT` to it.
- **Staff access**: admin is closed on every deployment (`src/lib/admin-access/guard.ts`) until real sign-in sits behind `adminGuard`. Until then nobody can cancel, check in or mark a no-show for a production booking. Running local admin against the production database would need the owner's connection string on a staff machine; this guide does not support that.
- **Content**: the building's real prices and availability (the seed's are demo values from its site's starting prices), its room sizes (not published; the seed stores 1 m² and the site shows none), verified reviews in place of the SAMPLE ones, the property's own photos in every slot ([README, Photos](../README.md#photos)), and a custom domain (see Mainland China below).

## Security notes

- **The Neon endpoint is reachable from the internet.** Anyone who has a connection string can connect from anywhere. It is protected by the role's password and by TLS: Neon rejects connections that do not use SSL/TLS ([connect securely](https://neon.com/docs/connect/connect-securely)). IP Allow, which limits connections to listed addresses, is a Scale plan feature, not part of Free ([IP Allow](https://neon.com/docs/introduction/ip-allow), [plans](https://neon.com/docs/introduction/plans)). Keep the strings in Vercel's environment and your password manager only. Password resets are per branch ([roles](https://neon.com/docs/manage/roles)): rotate a leaked password on every branch that has the role, `npx neonctl@9.26.0 roles reset-password <role> --branch <branch>`, then update `DATABASE_URL` and redeploy.
- **The runtime role** (`arahastay_app`) can read and write rows but not change the schema or create roles, so a leaked Vercel environment does not hand over the database.
- **Preview deployments** are behind Vercel Authentication under Standard Protection (all plans); production domains are public. Password protection is not available on Hobby.
- **Mainland China**: Vercel has no region or point of presence there, and `.vercel.app` domains can be blocked. Serve the site on a custom domain; even then Vercel cannot promise availability in mainland China.
