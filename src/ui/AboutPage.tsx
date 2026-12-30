import { ArrowLeft } from "lucide-react";
import { dateText } from "../core/format";
import { REPO } from "../core/site";
import type { SiteData } from "./useDataset";

/** The story behind the list, in the first person of the one who shared it. Numbers come from the list, so they stay true. */
export const AboutPage = ({ data, onBack }: { data: SiteData | null; onBack: () => void }) => (
  <main className="ai story">
    <button type="button" className="save" onClick={onBack}><ArrowLeft size={18} />Back to the jobs</button>
    <h1>Why this exists</h1>
    <p>I was looking at jobs in software houses, mostly in Lahore.</p>
    <p>The problem was, I had to open many job portals and company sites, one by one. And many times a portal had a job that was not on the company's own site. So I did not know if that job was real or not.</p>
    <p>So I asked Claude to make a list, and to keep only the jobs that are also on the company's own site. It did. Then I thought, why keep it to myself?</p>
    {data && <p>Right now it has {data.jobs.length.toLocaleString("en-US")} jobs from {new Set(data.jobs.map((j) => j.company)).size.toLocaleString("en-US")} companies, checked on {dateText(data.checkedOn)}. You can search by area, company or title. You can also add your CV, and it scores the jobs against it. Your CV stays in your browser.</p>}
    <p>To be honest, it will have mistakes. Jobs close, and some details can be wrong. So please check the company's page before you apply.</p>
    <p>It is open source, so it is as much yours as mine. If you have an update, or you want to change something, just do it :)</p>
    <div className="do">
      <a className="pill" href={REPO} target="_blank" rel="noopener noreferrer">Open it on GitHub</a>
      <a className="save" href={`${REPO}/issues/new/choose`} target="_blank" rel="noopener noreferrer">Report or add a job</a>
    </div>
    <p className="sign">Zulqarnain. Find me on <a href="https://www.linkedin.com/in/zulqarabbas" target="_blank" rel="noopener noreferrer">LinkedIn</a> or at <a href="https://zulqarnainabbas.dev" target="_blank" rel="noopener noreferrer">zulqarnainabbas.dev</a></p>
  </main>
);
