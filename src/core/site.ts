/**
 * The site's name, in one place. Change it here, run `npm run share-image`, and build: the header, page titles,
 * link previews, llms.txt, OpenAPI and the MCP server all follow.
 */
export const SITE_NAME = "Rozgar";
/** Browser tab, search results and link previews. "Rozgar" is Urdu for employment, so the title also says what the site is. */
export const SITE_TITLE = "Rozgar: tech jobs in Pakistan";
/** Lower case with dashes. The name AI clients show for the MCP server. */
export const SITE_ID = "rozgar";
/** The open source project. "Wrong or closed" links and the footer go here. */
export const REPO = "https://github.com/zulqar-abbas/rozgar";
/** Opens a ready-filled report about one job. The field names match `.github/ISSUE_TEMPLATE/wrong-job.yml`. */
export const reportUrl = (id: string, title: string): string => `${REPO}/issues/new?${new URLSearchParams({ template: "wrong-job.yml", title: `Wrong or closed: ${title}`, job: id })}`;
