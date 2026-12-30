<h1><img src="public/icon.svg" width="30" height="30" alt=""> Rozgar</h1>

Tech jobs in Pakistan from the companies' own career pages, that you can search by area, role and skills.

[![Check](https://github.com/zulqar-abbas/rozgar/actions/workflows/check.yml/badge.svg)](https://github.com/zulqar-abbas/rozgar/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-a4f069)](LICENSE)

**[rozgar.zulqarnainabbas.dev](https://rozgar.zulqarnainabbas.dev)**

![Rozgar with a search for React jobs in Johar Town and one job open](docs/screenshot.png)

## Why this exists
I was going through software house jobs, and they are everywhere. Some companies post them on their own website. Some use Workable, Greenhouse or Ashby. And some use Rozee, Mustakbil or Indeed. So I had to juggle many websites, one by one.

And still I could not search the way I wanted. For example, I am in Johar Town. Which software houses near me are hiring for my role, with my skills?

So I asked Claude to make one list, with proper filters. It went through the companies' own career pages and put the jobs in one place. Then I thought, why keep it to myself?

It is open source, so it is as much yours as mine. If something feels off, or you want to add something, go ahead and do it :)

## What you can do with it
- Search in plain words: `react developer johar town 3 years 100k`
- Filter by kind of work, skill, experience, pay, work type, area, city, level and date
- Add your CV, and it scores the jobs against it. The CV is read in your browser and never uploaded
- Save jobs. They are remembered in your browser only
- Ask from Claude or ChatGPT, through the address `/mcp`

**This is not perfect.** It is something that works for me, so I am sharing it. A robot reads the company sites. Some sites block it, and it can miss a job or get a detail wrong. Please check the company's page before you apply.

## Fix or add a job
The easy way: [open an issue](https://github.com/zulqar-abbas/rozgar/issues/new/choose). No code needed.
The other way: edit `data/jobs.source.json` and send a pull request. [CONTRIBUTING.md](CONTRIBUTING.md) shows how.

There is one rule: **the job must be on the company's own site or its own careers page.**

## Run it on your computer
Needs Node 22 or newer.

```bash
npm install
```
```bash
npm run build
```
```bash
npm run preview
```
Then open http://localhost:8788. `npm run dev` reloads faster while you edit, but without the AI search addresses.

## How it works
There is no server to look after and no database. The job list is a file, and the search runs in the visitor's browser.

| Folder | What is in it |
|---|---|
| `data/` | The job list and company logos |
| `src/core/` | Search, filters, CV reading and matching. No screens, no network |
| `src/ui/` | The screens |
| `functions/` | The same search for AI agents, on Cloudflare's free plan |
| `scripts/` | Turns the list into the site's files |
| `tests/`, `e2e/` | Logic tests (`npm test`) and browser tests (`npm run e2e`, after a build) |

`src/core/words.ts` holds what the search knows: other names for skills, areas and kinds of work. If a search misreads you, that is the file to change. Two helpers:
- `npx tsx scripts/try-search.mts react developer lahore` prints the top results
- `npx tsx scripts/check-search.mts` compares hundreds of searches with the real list

To put your own copy online, see [docs/publishing.md](docs/publishing.md).

## For AI agents
| Address | For |
|---|---|
| `/mcp` | Claude and other MCP clients. Tools: `search_jobs`, `match_jobs`, `get_job`, `list_filters` |
| `/openapi.json` | Custom GPT actions |
| `/api/search?q=react+lahore` | Any program |
| `/llms.txt` | Agents that browse. Explains the rest |

All of it is read only, with no sign-in and nothing private behind it. Found a security problem? See [SECURITY.md](SECURITY.md).

## License
The code is under the [MIT license](LICENSE). Company names and logos belong to their companies and are only used to say who is hiring. If yours should not be here, [tell us](https://github.com/zulqar-abbas/rozgar/issues/new/choose) and it comes down.
