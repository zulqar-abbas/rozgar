/**
 * Does this page say its job is over? Ordinary job text is full of the same words ("open until the position is filled", "our
 * last role was filled in a week"), so the page is read sentence by sentence. Pure functions.
 */

/** `sure`: about this job. Otherwise the words are there, but may be about something else, and a person or another day decides. */
export interface Closed { sure: boolean; words: string }

const JOB = String.raw`(?:job |vacant )?(?:position|role|job|vacancy|posting|opening|listing|post|requisition)s?(?: posting| listing| opening| advertisement| advert| ad)?`;
const OVER = String.raw`(?:(?:now|already|been|currently|since|recently|successfully|officially) ){0,3}(?:closed|filled(?! (?:with|on an?)\b)|expired|unavailable|removed|taken down|archived|deactivated)`;
const NOT_OPEN = String.raw`(?:(?:now|currently|unfortunately) ){0,2}(?:no longer|not)(?: currently)? (?:available|accepting|active|open|live|online|being advertised)`;
const VERB = String.raw`(?:(?:is|are|has|have|was|were) )`;
const OF = String.raw`(?: (?:for this [a-z]+|you are looking for|you.re looking for|you requested|you are trying to (?:view|apply for|access)|in question)){0,1}`;

/** "This position has been filled", "The job you are looking for is no longer available". */
const THIS = new RegExp(String.raw`\b(?:this|the|that|your)(?: [a-z-]+){0,2} ${JOB}${OF} ${VERB}(?:${OVER}|${NOT_OPEN})\b`, "i");
/** The same without "this": it may be about another job. */
const ANY = new RegExp(String.raw`\b${JOB}${OF} ${VERB}(?:${OVER}|${NOT_OPEN})\b`, "i");
/** A short line of its own: "Position closed", "Job is not available anymore", "Applications closed". */
const ALONE = new RegExp(String.raw`^\W*(?:sorry,? |status:? ?)?(?:this |the )?(?:${JOB}|applications?|hiring)${OF} ?${VERB}?(?:${OVER}|${NOT_OPEN})(?: anymore| at this time| now)?\W*$`, "i");
const APPLICATIONS = /\bapplications? (?:is|are) (?:no longer|not) (?:currently )?(?:being )?accepted\b|\bwe have (?:now |already |since |successfully )?(?:filled|closed) (?:this|the) (?:position|role|job|vacancy|posting|opening)\b|\bdeadline (?:for applications? |to apply )?has (?:now |already )?(?:passed|expired)\b|\bapplications? (?:for this [a-z]+ )?(?:is|are|have|has) (?:now |already |been )*closed\b|\b(?:we are|we.re|is|are|has|have)? ?(?:no longer|not(?: currently)?) (?:accepting|taking|considering|receiving) (?:new |any |more )*(?:applications|applicants|candidates|resumes|cvs)\b/i;
/** The company has no openings at all, said as a sentence of its own. */
const NONE = /^\W*(?:sorry,? |unfortunately,? )?(?:(?:there are|there.re|we have|we currently have|we do not have|we don.t have|currently,? there are) )?(?:currently |presently )?(?:no|any) (?:current(?:ly)? |open |active |available |job |new |vacant )*(?:openings?|vacanc(?:y|ies)|positions?|jobs?|roles?)(?: (?:available|right now|found|currently|open|at present|at (?:the|this) (?:moment|time)|for now|yet))*\W*$|^\W*(?:we are|we.re) (?:currently )?not (?:currently )?hiring(?: (?:currently|at the moment|at this time|right now))*\W*$/i;

/** "until the position is filled", "if this role is closed", "trouble applying? It says this job is closed": a condition right before the words. */
const CONDITION = /\b(?:until|till|if|once|when|whenever|unless|before|after|even though|as soon as|in case|it says|message|let you know|notify you|will inform you)\b[^,;:]{0,25}$/i;
/** "Other jobs: QA Engineer (this position is closed)", "our last role was filled in a week". */
const ABOUT_OTHERS = /\b(?:other|related|similar|last|previous|past|recent|each|every) (?:open )?(?:jobs?|positions?|openings?|roles?|vacancies)\b/i;
/** "Not open to agencies", "no longer accepting applications by email": it is closed to someone or to one way, not over. */
const ONLY_FOR = /^ (?:to|for|from|by|via|through|outside)\b(?! (?:new |further |any )*(?:applications?|applicants?|candidates|submissions)(?: (?:now|anymore|at this time))?\W*$| this\b| the (?:position|role|job)\b)/i;
/** One word on a line of its own can be a label of this job or of anything else on the page. */
const LONE = /^\W*(?:status\W{0,3})?(?:closed|expired|filled)\W*$/i;
const MAX_SENTENCE = 400;

/** The page's own words that this job, or all hiring, is over; null when it says no such thing. Give it only the part about this job. */
export const closedIn = (text: string): Closed | null => {
  let maybe: Closed | null = null;
  for (const sentence of text.split(/[\n!?]|\.(?=\s|$)/)) {
    const s = sentence.trim().slice(0, MAX_SENTENCE).replace(/n[\u2019']t\b/gi, " not").replace(/\b(we)[\u2019']ve\b/gi, "$1 have");
    if (LONE.test(s)) { maybe ??= { sure: false, words: s }; continue; }
    if (s.length < 6 || ABOUT_OTHERS.test(s)) continue;
    for (const [re, sure] of [[ALONE, true], [NONE, true], [THIS, true], [APPLICATIONS, true], [ANY, false]] as const) {
      const m = re.exec(s);
      if (!m || CONDITION.test(s.slice(0, m.index))) continue;
      if (!/(?:filled|expired|removed|passed)$/i.test(m[0]) && ONLY_FOR.test(s.slice(m.index + m[0].length))) continue;
      const words = m[0].trim().slice(0, 100);
      if (sure) return { sure, words };
      maybe ??= { sure, words };
    }
  }
  return maybe;
};
