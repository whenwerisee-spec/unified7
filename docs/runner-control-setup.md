# UNIFIED7 Render-hosted runner console

## What it does

The console is served by the existing UNIFIED7 web service at:

`https://unified7-wszf.onrender.com/runner-admin.html`

It reuses the signed-in UNIFIED7 browser session. Both status and dispatch endpoints require a valid session, an MFA claim, and the configured sovereign-admin allowlist. Dispatch is limited to `runner-ci.yml` and rate-limited to three requests per minute.

The console does not provide wallet signing, transfers, trading, ledger writes, or deployment controls.

## Server configuration

In the Render service environment for `unified7`, add:

- `RUNNER_GITHUB_TOKEN`: a fine-grained GitHub personal access token restricted to `whenwerisee-spec/unified7`, with **Actions: Read and write** and **Metadata: Read-only**.
- `RUNNER_GITHUB_REPOSITORY`: optional; if set, must be exactly `whenwerisee-spec/unified7`. Other repositories are rejected.
- `RUNNER_GITHUB_BRANCH`: optional; defaults to `main`; must be a valid Git ref name.

- `SOVEREIGN_ADMIN_EMAILS`: in production, this must contain the operator's exact account email in the comma-separated admin allowlist. Runner control deliberately fails closed when this setting is absent and does not inherit the legacy hard-coded admin-email fallback. Preserve existing authorized administrators when updating this value.

Do not put the token in WordPress content, client-side JavaScript, source control, or chat. Do not replace the existing Render environment-variable set; add the new key using the merge/update operation. Restrict the token to this repository and rotate it if it is ever exposed.

## Operator steps

1. Sign in to the production UNIFIED7 application in the same browser.
2. Complete MFA.
3. Open `/runner-admin.html` on the same origin.
4. Select **Refresh status**. The console should show the authenticated session and whether the server-side GitHub token is configured.
5. Select **Dispatch CI run** only when a CI run is intended. Confirm the browser prompt.
6. Inspect the resulting run in GitHub Actions. A successful dispatch response means GitHub accepted the request; it does not mean the workflow passed.

## Validation and operational notes

- Confirm the Render deployment contains the reviewed PR commit before using the console.
- Confirm a successful Actions run and inspect its jobs and conclusion.
- If the API returns `github_runner_not_configured`, configure the token on Render.
- If GitHub reports `startup_failure` with zero jobs, this is a runner/workflow startup issue; it is not evidence that tests passed.
- The WordPress free site can link to this same-origin console. Installing a WordPress plugin is not required.

## Security boundaries

The browser sends only the existing UNIFIED7 bearer session token. GitHub credentials remain on the server. Every endpoint checks session authentication, MFA, and admin authorization. The dispatch endpoint is pinned to `whenwerisee-spec/unified7` and `runner-ci.yml`, validates the configured branch, uses a 10-second GitHub request timeout, suppresses raw upstream error bodies, and returns `Cache-Control: no-store`. Its rate limit is per process; use a shared rate-limit store before relying on a global quota across multiple service instances.
