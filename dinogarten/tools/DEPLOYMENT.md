# Publish Dinogarten on Cloudflare Pages

GitHub Actions builds and tests the website and offline game together. A successful run on `main` keeps the tested `out/site/` artifact for 14 days. Publishing is a manual upload of that artifact to the existing **dinogarten** Pages project. GitHub needs no Cloudflare credentials.

## Maintainer setup

Use Node.js 24, the pinned pnpm version, GitHub CLI, and a Cloudflare account with access to the **dinogarten** Direct Upload project. From `dinogarten/`, install the deployment dependencies once.

```sh
pnpm --dir tools/deploy install --frozen-lockfile
```

Run `gh auth login` or `pnpm --dir tools/deploy exec wrangler login` if a session has expired.

## Check, preview, and publish

Run these commands from `dinogarten/`.

| Command | What it does |
| --- | --- |
| `pnpm deploy:check` | Finds the successful website workflow for remote `main`, verifies the downloaded artifact, and checks access to the production project. |
| `pnpm deploy:preview` | Serves the same tested artifact on this machine at http://127.0.0.1:8794/. |
| `pnpm deploy:production` | Verifies the current remote `main` artifact and uploads it to the production branch. |

Wait for the workflow to finish before checking a new commit. If its artifact expired, rerun the [website workflow](https://github.com/pardamike/education/actions/workflows/site.yml) for the current `main`. Compare the printed commit before previewing and publishing if `main` changes between those commands.

Preview the homepage, guide, privacy page, and `/app/` in desktop and landscape phone layouts. Open the game and wait for **Ready offline**, disconnect, then close and reopen it from the same bookmark or Home Screen icon. Resume a lesson and check its sound. For an installed copy, open the icon online before creating a player. Preview and production each have their own browser storage.

## Production configuration

The homepage, guide, and privacy page are public and crawlable. The game’s manifest ID, start URL, and service worker scope are all `/app/`. The game uses `noindex`. Keep automatic analytics, HTML rewriting, and custom cache rules off so Cloudflare serves the exact bytes that the service worker verifies.

The [Bulk Redirects CSV](deploy/cloudflare-redirects.csv) records the aliases that redirect to `https://dinogarten.com` with the original path and query string. That includes the `dinogarten.pages.dev` project domain and its deployment subdomains. After publishing, check the live homepage, `/app/`, and an unknown URL for the expected 404. Verify offline setup in a fresh browser profile and check that a returning profile can reopen its saved game.

## Rollback

In the project's Cloudflare **Deployments** view, select a previously successful production deployment and choose **Rollback to this deployment**. Revert the faulty change in Git so the next publish keeps the fix. Reopen the game online and close any older game windows so the restored service worker can activate. Keep site data to preserve player saves. Devices that remain offline continue using their cached game until they reconnect.
