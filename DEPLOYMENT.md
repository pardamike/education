# Publish Dinogarten on Cloudflare Pages

The homepage, learning guide, privacy page and offline game ship together. GitHub Actions builds a static folder and runs the tests. The release command downloads that tested folder to the maintainer’s machine and publishes it with Wrangler. Pushing to main never publishes the site. There are no Cloudflare credentials in GitHub.

## Release commands

Use Node 24, pnpm 10.28.2, GitHub CLI and a Cloudflare account with access to the existing **dinogarten** Direct Upload project. Run these from `dinogarten/`. Run `gh auth login` or `pnpm exec wrangler login` if a session has expired.

```sh
pnpm install --frozen-lockfile
pnpm deploy:check
```

The check reads GitHub and Cloudflare without uploading. It looks for the latest [Website and offline game run](https://github.com/pardamike/education/actions/workflows/site.yml) for the current **remote main** commit, downloads its artifact and checks the site and app files. It ignores the contents of a developer’s local build folder. If the run is still in progress, wait for it to finish. Artifacts are kept for 14 days. Run the workflow again on main to refresh one.

To preview the tested release **on this computer only**, run the following.

```sh
pnpm deploy:preview
```

Open http://127.0.0.1:8794/ on the same computer. This command downloads the tested GitHub artifact and serves it on the loopback interface. It never publishes a Pages preview. Press Control-C to stop. Check the homepage, device instructions and game in desktop and landscape phone layouts. Once you see **Ready offline** inside the game, turn off the network, completely close it, reopen using the same icon or bookmark, then resume a lesson and check the sound. On Apple devices, open the installed app online before starting a player. Preview saves are separate from the live site.

For **production**, check that the commit printed by the check is the one you intend to release. If main has changed since the preview, the command will select the new main build. To publish, run the following.

```sh
pnpm deploy:production
```

This uploads the tested artifact to the Pages production branch, `main`. No separate assets, app store packages, database, Pages Functions, or signing keys are required. Share https://dinogarten.com/ and https://dinogarten.com/app/ with families. Use the live address to verify installation on real phones and tablets.

## First launch and DNS

1. Confirm that the dinogarten.com zone is active in the Cloudflare account that owns the **dinogarten** Pages project. Preserve existing email and verification records.
2. Under **Workers & Pages → dinogarten → Custom domains**, add **dinogarten.com**. Allow Pages to configure the apex record and wait for the domain and HTTPS certificate to be active. Use [Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/) to associate the hostname before adding any manual DNS records.
3. In [Bulk Redirects](https://dash.cloudflare.com/?to=/:account/bulk-redirects), import [the two redirect rows](dinogarten/tools/cloudflare-redirects.csv) as a list and enable a rule for it. Both `www.dinogarten.com` and `dinogarten.pages.dev` should permanently redirect to `https://dinogarten.com` with the path and query intact. The Pages row includes subdomains to cover deployment hashes and branch aliases. If a list already exists, update its entries instead of adding duplicate rules. Check the response for `/app/` on both hostnames. Each origin has separate player storage. See [Cloudflare’s instructions](https://developers.cloudflare.com/pages/how-to/redirect-to-custom-domain/).
4. Leave automatic analytics, third-party script injection, HTML rewriting, and custom cache rules off. The service worker verifies the game files during installation. Changing their bytes in transit can prevent offline setup. Pages serves the files and processes ordinary web requests. The game has no player API.
5. Check the public URLs below. Confirm the homepage has no noindex directive, the game shows **Ready offline**, and an unknown URL returns HTTP 404. Test with a fresh profile. Check a second time with a saved player after an update.

```text
https://dinogarten.com/
https://dinogarten.com/guide/
https://dinogarten.com/privacy/
https://dinogarten.com/app/
https://dinogarten.com/app/app.webmanifest
https://dinogarten.com/app/sw.js
https://dinogarten.com/robots.txt
https://dinogarten.com/sitemap.xml
```

The public landing pages are crawlable. The canvas game at `/app/` uses noindex. Its manifest ID, scope, start URL and service worker scope all stay at `/app/`. The homepage is outside that scope. Families should save the game address for offline use.

## Search launch

Verify the **dinogarten.com** Domain property with a DNS TXT record in [Google Search Console](https://search.google.com/search-console). Submit the sitemap URL above, then inspect the homepage and learning guide with the live URL test and request indexing. Confirm Google’s selected canonical once crawled. See [Search Console setup](https://developers.google.com/search/docs/monitor-debug/search-console-start) and [recrawl guidance](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl).

Check impressions, clicks, and search phrases in Search Console after launch. Look for parent searches about kindergarten dinosaur games, letter sounds, counting eggs, and offline play. Improve the examples that answer those questions and share the guide with teachers who find it useful. This works without tracking players or adding an analytics script.

## Rollback

In the Pages project, open **Deployments**, find a previously successful production deployment, and choose **Rollback to this deployment**. See [Cloudflare’s rollback guide](https://developers.cloudflare.com/pages/configuration/rollbacks/). Fix or revert the faulty commit in Git as well. Reopen the game online and close all older game windows so the restored worker can activate. Avoid clearing site data, which would erase players. A device that stays offline continues using its cached game until it reconnects.
