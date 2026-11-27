# Production deployment (M10)

## Architecture

One Railway web service runs Express and serves the compiled Angular browser application on the same HTTPS origin. A dedicated PostgreSQL service is reachable through Railway's private network. GitHub Pages publishes only the `portfolio/` directory, not the dynamic application. Keep a single web replica for this MVP (the existing rate limiter is in memory).

The Docker build uses Node 24 LTS (24.15+ required by the Angular lockfile), `npm ci` in each project and a non-root runtime. No new package dependencies or database migrations are introduced. The pre-deploy command runs existing migrations in one transaction, before accepting traffic. The application refuses production startup if migrations are pending or the browser build is absent. The Angular CLI critical-CSS inline event handler is disabled to preserve Helmet's script CSP; budgets remain unchanged. `/api` routes and errors stay JSON, HTML is not cached, and missing JS/CSS assets are not rewritten to the SPA.

## 1. Commit and push

From the repository root, using Git Bash:

```bash
npm --prefix backend run build && npm --prefix frontend run build
npm --prefix frontend test -- --watch=false
git status --short
git diff --stat
```

Check the staged file list before publishing. Do not include real .env files, database dumps, fixture scripts containing real identifiers, credentials, screenshots of patient data, or private documents. Ensure the repository has no secrets in its earlier history either. Rotate any exposed secrets before making a repository public.

```bash
git add Dockerfile .dockerignore railway.toml backend/src/app.ts backend/src/server.ts backend/src/scripts/migrate-production.ts frontend/angular.json frontend/package.json frontend/scripts docs README.md portfolio .github/workflows/pages.yml
git diff --cached --stat
git commit -m "feat(deployment): configure production hosting and academic portfolio"
git push origin main
```

## 2. Railway setup

1. Open https://railway.com/new and create a project. Add a PostgreSQL database, name it `Postgres`, wait for it to become healthy. Ensure it has a persistent volume and configure backups when available. The database should be new, not a copy of development. Disable/remove its public TCP proxy if one was created automatically; do not expose PostgreSQL publicly.
2. Add a GitHub repository service from the same project and environment. Authorize the repository and select `main`. Name the web service `clinic-scheduling-app`. Leave Root Directory at the repository root (`/`); both projects must be in the Docker build context. The root Dockerfile and `railway.toml` should be detected. Keep one replica. Do not override the start command. If an initial deploy starts before variables are ready, configure them and redeploy.
3. Generate a fresh session secret locally (do not paste it into Git or chat):

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

4. In the **web service** Variables tab, use Raw Editor or add each variable. Replace the SESSION_SECRET placeholder with the output. If the PostgreSQL service name differs, change every reference accordingly. The database variable names must match those visible on the Postgres service.

```dotenv
NODE_ENV=production
PORT=3000
TRUST_PROXY=true
DB_HOST=${{Postgres.PGHOST}}
DB_PORT=${{Postgres.PGPORT}}
DB_USERNAME=${{Postgres.PGUSER}}
DB_PASSWORD=${{Postgres.PGPASSWORD}}
DB_DATABASE=${{Postgres.PGDATABASE}}
SESSION_SECRET=REPLACE_WITH_96_HEX_CHARACTERS
SESSION_IDLE_TIMEOUT_MINUTES=30
SESSION_ABSOLUTE_TIMEOUT_HOURS=12
```

5. Apply staged variable changes. In Deploy settings, confirm pre-deploy `node dist/scripts/migrate-production.js` and healthcheck `/api/ready`. The image working directory is `/app/backend`. Set a pre-deploy timeout (e.g. 180 seconds) if available. `TRUST_PROXY=true` means Express trusts one proxy hop; this setup assumes the service is only reachable through the Railway edge for public traffic. Keep HTTPS and verify real cookie behavior.
6. On the web service, Settings > Networking > Public Networking > Generate Domain. Target port 3000. Open the HTTPS domain; save it for the remaining steps. Do not create a public domain for the database.

Expected log: `Production migrations applied: 3.` on the initial blank database (0 on subsequent unchanged deployments), followed by `Database connection established.` and `Environment: production`. If migration fails, inspect logs before retrying; verify the database user can create uuid-ossp and btree_gist extensions. Do not use synchronize or reset a production database. If a deploy fails, inspect the Railway build/runtime logs; fix the error, then redeploy.

## 3. Initialize the new database

Install Railway CLI following https://docs.railway.com/cli (on Windows use PowerShell/Windows Terminal if Git Bash does not supply a real TTY). From the root:

```bash
npm install -g @railway/cli
railway login
railway link
railway ssh --service clinic-scheduling-app
```

Select the correct project and production environment. Alternatively use the dashboard's Copy SSH Command. Inside the interactive remote shell:

```sh
cd /app/backend
node dist/scripts/create-admin.js
exit
```

The existing CLI prompts for administrator name, email, phone, password and confirmation. Use fresh private credentials. Never create a public administrative account or put credentials in Git. The CLI must run in the Railway service container because `PGHOST` is private. Do not use `railway run` locally with the private hostname.

Login through the deployed website. Add the two demonstration services and configure business hours for at least one future bookable day, using the admin dashboard. Use intended prices/durations and schedule; no data import. Register a fictitious customer through the published website. Only use synthetic data until the clinic has accepted the system, privacy notices and retention/access processes are reviewed, and backup/restore is tested.

## 4. Production acceptance

From root in Git Bash, set the actual HTTPS URL:

```bash
read -rp 'Production HTTPS URL: ' SMOKE_ORIGIN
export SMOKE_ORIGIN
curl --fail --silent --show-error "$SMOKE_ORIGIN/api/ready"
read -rp 'Customer email: ' SMOKE_CUSTOMER_EMAIL
read -rsp 'Customer password: ' SMOKE_CUSTOMER_PASSWORD; echo
read -rp 'Admin email: ' SMOKE_ADMIN_EMAIL
read -rsp 'Admin password: ' SMOKE_ADMIN_PASSWORD; echo
export SMOKE_CUSTOMER_EMAIL SMOKE_CUSTOMER_PASSWORD SMOKE_ADMIN_EMAIL SMOKE_ADMIN_PASSWORD
npm --prefix frontend run production:check
unset SMOKE_ORIGIN SMOKE_CUSTOMER_EMAIL SMOKE_CUSTOMER_PASSWORD SMOKE_ADMIN_EMAIL SMOKE_ADMIN_PASSWORD
```

Expected: 5 shell checks + 27 API checks, zero skipped with both accounts and at least one active service. This checks HTTPS, HTML and CSP headers, deep links, JS bundle, missing assets, API JSON, readiness, session cookie flags (when cookies are issued), access policy and read contracts. It does not execute Angular in a browser. Then use normal and incognito windows: home, login and refresh a protected route; create a future booking, confirm in admin, cancel as customer and verify the original slot is available again. Check one mobile viewport. Retain only fictitious demonstration records. Record results; do not claim unexecuted checks.

## 5. GitHub Pages portfolio

The portfolio is a static site, not the scheduling application. The included diagrams are simplified reconstructions from current code, not the original academic UML/Figma artifacts. Replace/add the original diagrams and prototypes if available; review public content before upload. In `portfolio/config.js`, fill `application` with the actual HTTPS app URL and `repository` with the public HTTPS GitHub repository URL (`git remote -v` to identify it; do not copy a URL containing a token). Commit and push:

```bash
git add portfolio/config.js
git commit -m "docs(portfolio): add published application and repository links"
git push origin main
```

In the GitHub repository, Settings > Pages > Source > GitHub Actions. Then Actions > Publish academic portfolio > Run workflow on main (if it did not start automatically). Only `portfolio/` is uploaded. Open the generated Pages URL and check diagrams and both links. GitHub Free requires a public repository for Pages; verify permissions and do not publish sensitive content.

## 6. Operations and handover

Keep a single instance, monitor usage and logs, enable database backups and test restoration before real patient use. A rollback of the web image does not revert schema changes. Future migrations must be reviewed and backwards-compatible with the previous version during rolling deployment. Keep the PostgreSQL volume; never delete the database to fix an application deploy. Avoid recording dashboard variables, cookies or real personal data in videos. The academic release is an MVP, not a certification of commercial readiness.

Official references: https://docs.railway.com/databases/postgresql · https://docs.railway.com/deployments/pre-deploy-command · https://docs.railway.com/networking/public-networking · https://docs.railway.com/cli/ssh · https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
