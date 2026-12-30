# Putting a copy online, free

You need a Cloudflare account. The free plan covers page visits without a limit and 100,000 AI searches a day.

1. Set the name and repository in `src/core/site.ts`, then draw the link preview: `npm run share-image`
2. Sign in once: `npx wrangler login`
3. Build with your address. It stops if something would look broken in public:
   ```bash
   SITE_URL=https://jobs.example.com npm run release
   ```
4. Publish: `npx wrangler pages deploy dist --project-name your-project --branch main`
5. For your own subdomain, first add it in Cloudflare (Workers & Pages, the project, Custom domains). Then add a CNAME record where the domain is managed, pointing to the project's `.pages.dev` address. In the other order it shows error 522. If you ever delete the project, delete that record too

Settings worth making:
- Two-step sign-in on every account involved. That is the real way in
- Cloudflare, the project, Settings, Runtime: "Fail open", so the site stays up if the free AI limit is used up

## Keeping it fresh
The site hides a job once its closing date passes. The ready-made files (`/api/*.json`, `/jobs/*`, the sitemap, `llms.txt`) only change when you build and publish again, so do that weekly at the least.

`npm run refresh` checks every job at its company's own site and looks for new ones. It takes a while, because it asks each site one thing at a time and obeys its robots.txt.
- It only looks, and writes what it found to `.refresh/report.md`. Read that first
- `npm run refresh -- --write` also saves the new list. It refuses when the result looks wrong, for example when more than 15% of the jobs would go at once
- A company that does not want to be listed goes into `data/removed.json`. It is never visited again

On GitHub this runs by itself every Monday and Thursday (`.github/workflows/refresh.yml`). It tests the site with the new list and opens one pull request with a report. Nothing changes until you merge it, and a newer one replaces it.
- Turn on Settings, Actions, General, "Allow GitHub Actions to create and approve pull requests", or it can only leave a branch
- To run it now: Actions, Refresh, Run workflow
- If a run looks wrong it stops, changes nothing, and GitHub emails you
- GitHub switches the timer off after 60 days without activity in the repository

Some hosting companies block GitHub's servers, so the robot cannot see about one in ten of the jobs. A Mac can look at those sites the evening before: `scripts/mac/install.sh`. It leaves its answers on the branch `refresh-help` and changes nothing else.
- It works in its own copy of the project under `~/Library/Application Support`, not in the folder you work in
- The report says so when that Mac has not looked for 6 days. A job that nobody could see for 14 days leaves the list
- `scripts/mac/install.sh uninstall` removes it again
