# Helping out

You do not need to ask first. Small fixes are very welcome.

## Fix, add or remove a job
Not a developer? [Open an issue](https://github.com/zulqar-abbas/rozgar/issues/new/choose) and paste the link. That is enough.

To do it yourself, edit `data/jobs.source.json`. Each job is one line:

- **Closed job:** delete its line
- **Wrong detail:** change it in that job's line
- **New job:** copy a similar line and change it. Add the company to `data/companies.json` too, so its jobs are checked again later

What matters:
- The job must be on the **company's own site** or its own careers page. `url` is that page, and `confirmedOn` is `"company"`. A job seen only on a job portal does not go in, however real it looks
- Write only what the post says. If it does not state pay or experience, use `null`. Please do not guess
- Do not copy the description. We link to it
- No personal emails, phone numbers or home addresses
- `id` is lower case with dashes, and different from every other one
- `skills` and `tags` use names from `src/core/data/skills.json`. `tags` are the ones in the job title

Then check it:
```bash
npm run build && npm test
```
The build stops and tells you which job has a problem.

## Change the code
```bash
npm install && npm run build && npm run preview
```
- Logic goes in `src/core/`, screens in `src/ui/`
- TypeScript strict, no `any`
- If you fix a bug, add a test that fails without your fix
- The CV never leaves the browser. A test guards this, and changes that break it will not be merged

Browser tests need a browser once: `npx playwright install chromium`, then `npm run e2e`.
