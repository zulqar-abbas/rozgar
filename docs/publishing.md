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
