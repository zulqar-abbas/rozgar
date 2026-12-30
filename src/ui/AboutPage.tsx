import { ArrowLeft } from "lucide-react";
import { dateText } from "../core/format";
import { REPO } from "../core/site";
import type { SiteData } from "./useDataset";

/** The story behind the list, in the first person of the one who shared it. Numbers come from the list, so they stay true. */
export const AboutPage = ({ data, onBack }: { data: SiteData | null; onBack: () => void }) => (
  <main className="ai story">
    <button type="button" className="save" onClick={onBack}><ArrowLeft size={18} />Back to the jobs</button>
    <h1>Why this exists</h1>
    <p>I was going through software house jobs, and they are everywhere. Some companies post them on their own website. Some use Workable, Greenhouse or Ashby. And some use Rozee, Mustakbil or Indeed. So I had to juggle many websites, one by one.</p>
    <p>And still I could not search the way I wanted. For example, I am in Johar Town. Which software houses near me are hiring for my role, with my skills?</p>
    <p>So I asked Claude to make one list, with proper filters. It went through the companies' own career pages and put the jobs in one place. Then I thought, why keep it to myself?</p>
    {data && <p>Right now it has {data.jobs.length.toLocaleString("en-US")} jobs from {new Set(data.jobs.map((j) => j.company)).size.toLocaleString("en-US")} companies, checked on {dateText(data.checkedOn)}. You can search by your area, role, skills and experience. You can also add your CV, and it scores the jobs against it. Your CV stays in your browser.</p>}
    <p>This is not perfect. It is something that works for me, so I am sharing it. A robot reads the company sites, and it can miss a job or get a detail wrong. Not every job says its area. So please check the company's page before you apply.</p>
    <p>It is open source, so it is as much yours as mine. If something feels off, or you want to add something, go ahead and do it :)</p>
    <div className="do">
      <a className="pill" href={REPO} target="_blank" rel="noopener noreferrer">Open it on GitHub</a>
      <a className="save" href={`${REPO}/issues/new/choose`} target="_blank" rel="noopener noreferrer">Report or add a job</a>
    </div>
    <p className="sign">Zulqarnain. Find me on <a href="https://www.linkedin.com/in/zulqarabbas" target="_blank" rel="noopener noreferrer">LinkedIn</a> or at <a href="https://zulqarnainabbas.dev" target="_blank" rel="noopener noreferrer">zulqarnainabbas.dev</a></p>
  </main>
);
