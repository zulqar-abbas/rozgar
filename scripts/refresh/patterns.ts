/**
 * The wording that job pages use, as patterns. They come from the first collection of 30 December 2026, where each one was
 * added because a real page needed it. `places.ts`, `facts.ts`, `remote.ts` and `pages.ts` decide what a match means.
 */

/** Cities in Pakistan the list knows, with their short forms. */
export const CITY: readonly (readonly [name: string, re: RegExp])[] = [
  ["Lahore", /\blahore\b|\blhr\b/i],
  ["Karachi", /\bkarachi\b|\bkhi\b/i],
  ["Islamabad", /\bislamabad\b|\bisb\b/i],
  ["Rawalpindi", /\brawalpindi\b|\bpindi\b/i],
  ["Faisalabad", /\bfaisalabad\b/i],
  ["Multan", /\bmultan\b/i],
  ["Peshawar", /\bpeshawar\b/i],
  ["Sialkot", /\bsialkot\b/i],
  ["Gujranwala", /\bgujranwala\b/i],
  ["Hyderabad", /\bhyderabad\b(?!.{0,20}india)/i],
  ["Quetta", /\bquetta\b/i],
  ["Gujrat", /\bgujrat\b/i],
  ["Bahawalpur", /\bbahawalpur\b/i],
  ["Abbottabad", /\babbottabad\b/i],
  ["Sahiwal", /\bsahiwal\b/i],
  ["Sargodha", /\bsargodha\b/i],
];
export const PAKISTAN = /pakistan|\bpk\b|\bpak\b|sindh|\bkpk\b|\blahore\b|\blhr\b|\bkarachi\b|\bkhi\b|\bislamabad\b|\bisb\b|\brawalpindi\b|\bpindi\b|\bfaisalabad\b|\bmultan\b|\bpeshawar\b|\bsialkot\b|\bgujranwala\b|\bhyderabad\b(?!.{0,20}india)|\bquetta\b|\bgujrat\b|\bbahawalpur\b|\babbottabad\b|\bsahiwal\b|\bsargodha\b/i;
/** Places outside Pakistan. */
export const ABROAD = /\b(usa?|united states|u\.s\.|america|canada|toronto|uk|united kingdom|london|england|manchester|birmingham|india|bangalore|bengaluru|mumbai|pune|gurgaon|noida|chennai|hyderabad,? india|uae|dubai|abu dhabi|sharjah|emirates|ksa|saudi|riyadh|jeddah|dammam|qatar|doha|kuwait|bahrain|oman|muscat|egypt|cairo|jordan|amman|turkey|istanbul|germany|berlin|munich|france|paris|spain|madrid|barcelona|portugal|lisbon|poland|warsaw|krakow|ukraine|romania|bucharest|bulgaria|sofia|serbia|belgrade|netherlands|amsterdam|ireland|dublin|sweden|stockholm|australia|sydney|melbourne|new zealand|singapore|malaysia|kuala lumpur|philippines|manila|indonesia|jakarta|vietnam|thailand|bangkok|china|shanghai|shenzhen|beijing|japan|tokyo|korea|seoul|hong kong|taiwan|brazil|mexico|argentina|colombia|chile|kenya|nairobi|nigeria|lagos|ghana|south africa|johannesburg|israel|tel aviv|herzliya|bangladesh|dhaka|sri lanka|colombo|nepal|kathmandu|new york|texas|california|san francisco|austin|boston|chicago|seattle|illinois|philadelphia|florida|atlanta|denver|switzerland|zurich|italy|milan|austria|vienna|czech|prague|hungary|budapest|greece|athens|denmark|copenhagen|norway|finland|belgium|brussels|estonia|latvia|lithuania|cyprus|malta|morocco|tunisia|algeria|iraq|uzbekistan|kazakhstan|georgia|armenia|azerbaijan|latam|emea|cedex|noram)\b/i;
export const ABROAD_CARD = /\b(ksa|saudi arabia|riyadh|jeddah|dubai|uae|abu dhabi|bahrain|qatar|doha|kuwait|oman|london|dallas|new york|texas|california|canada|toronto|germany|berlin|egypt|cairo|india|turkey|malaysia|singapore|australia|philippines|bangladesh|united states|united kingdom)\b/i;
export const UK_US_ENDING = /,\s*(UK|USA?|United Kingdom|United States|England|Scotland|Wales|CA|NY|TX|IL|MA|WA|FL|NJ|VA|GA)\s*$/;

/** A word that ends most job titles. */
export const ROLE = /\b(engineer|developer|architect|designer|analyst|manager|lead|intern|internee|internship|representative|marketer|recruiter|accountant|writer|artist|animator|executive|specialist|officer|consultant|administrator|scientist|associate|trainee|owner|master|director|editor|programmer|coordinator|strategist|expert|assistant|agent|technician|supervisor|instructor|trainer|operator|sre|bookkeeper|modeler|producer|receptionist|tester|sqa|qa|generalist|setter|closer|admin|head|partner|auditor|advisor|buyer|planner|support|bidder|\w*writer|\w*grapher|\w*marketer|\w*person|hr|cto|cfo)s?\b/i;
/** Words that show a short text could be a job title, and words that show it is a sentence or a menu entry. */
export const TITLE_WORD = /engineer|developer|architect|designer|\bqa\b|sqa|tester|analyst|manager|\blead\b|intern\b|internship|internee|sales|representative|marketing|marketer|\bseo\b|recruit|accountant|accounts|finance|support|writer|artist|animator|executive|specialist|officer|consultant|administrator|scientist|associate|trainee|devops|product owner|scrum|director|editor|programmer|coordinator|strategist|expert|assistant|head of|agent|technician|supervisor|instructor|trainer|partner|operator|\bsre\b|bookkeeper|controller|modeler|producer|receptionist/i;
export const NOT_A_TITLE = /\bhire\b|hiring a|services?\b.*(company|solution)|our (team|services|process)|why |how to|privacy|cookie|read more|learn more|testimonial|copyright|we are|we\'re|join our|^(our|the|what|about|meet) |\?$|@|https?:|salary guide|outsourc|staff augment|dedicated (team|developer)|years? of experience|responsib|ability to|knowledge of|bachelor|must have|\.$/i;
/** Department names, slogans and other headings that sit where job titles usually are. */
export const HEADING = /^employee support|support services$|^head office(?!.*(?:manager|engineer|officer|executive|assistant|admin))|policy( at .*)?$|^(let.s |your trusted|faqs|software for|graph8 for|stories told|how .* uses|get in touch|process:|engineering (benefits|culture)|cfos? and|procure-to|recruit ease|bit programmers careers|revops|lumida careers|staff augment|early careers:|empower|nust|fast -|graduate student|entry$|junior to mid)|notice$|disclaimer|careers$|department$|career path|join our team|join ahya|talent pipeline|\[simulation\]|: the caree|maintenance and support|^(sales|finance|engineering|software engineering|marketing|digital marketing|sales (&|and) marketing|marketing (&|and) sales|it support (&|and) services|internships?|marketing (&|and) communications|manager|director|other|admin|support|local sales|international sales|lead generation|web project|software partner|lums|senior \/ manager|lead engagements|lead qualification|part-time\/?)$|^(air|comsats|pieas|pmas|nust|fast|lums|giki|uet|itu|iba|ned)\b(?!.*(engineer|developer|manager|intern))|campus ambassador|arid university/i;

/** A heading of a page that is not there, even when the server answers "all fine". */
export const NOT_FOUND = /\b404\b|(?:page|job|position) (?:was |is |could |can)?(?:not|n.t) (?:be )?found|page (?:does not|doesn.t|no longer) exists?/i;
/** Where a page starts to list other jobs. */
export const OTHER_JOBS = /\n[^\n]{0,20}\b(?:related|similar|other|more|latest|recent)\b(?![^\n]{0,20}\b(?:this|the)\b)[^\n.]{0,20}\b(?:jobs|positions|openings|roles|vacancies|opportunities|careers)\b[^\n]{0,80}(?=\n|$)|\n[^\n]{0,20}\b(?:you (?:may|might)(?: also)? (?:like|be interested)|(?:jobs|roles) (?:you|for you))\b/i;
/** Lines that can start such a list, or be a menu above this job. */
export const PERHAPS_OTHER_JOBS = /\n(?!\W*(?:all|back to|load|(?:view|see|browse|explore) (?:all|our|open|the))\b)[^\n]{0,20}\b(?:explore|current|open|our)\b[^\n.]{0,20}\b(?:jobs|positions|openings|roles|vacancies|opportunities)\b[^\n]{0,80}(?=\n|$)/i;
/** States and cities of India whose names or neighbours also exist in Pakistan. */
export const INDIA = /\bindia\b|telangana|andhra|ludhiana|mohali|chandigarh|amritsar|jalandhar|haryana|gurugram|gurgaon|noida|bengaluru|bangalore|mumbai|chennai/i;

/** The path of a page about one job. */
export const JOB_PATH = /\/(careers?|jobs?|job[-_]?openings?|vacanc(y|ies)|positions?|openings?|opportunit(y|ies)|join-us|awsm_job_openings|job[-_]?listings?|current-openings|apply|hiring|roles?|career[-_]\w+|job[-_]\w+)\/[^\/]+|[?&](job|gh_jid|id|position|jobid)=|\/(career|job)s?[-_](detail|opening|description)/i;

/** A line about the company, not the job. Skills named there are not asked of the applicant. */
export const ABOUT_COMPANY = /\b(we are|we're|we have|we help|we provide|we specialize|who we are|about us|about the company|our (clients|company|mission|vision|customers|team is|story|services)|founded|headquarter|leading (provider|software|global|technology|it)|privacy|equal opportunit|personal data|gdpr|recruitment (process|fraud)|life at|why join|perks|benefits|all rights reserved|copyright|cookie|partner ecosystem|is an? .{0,40}(company|agency|firm|startup|provider|platform|studio|consultancy))\b/i;
export const NEGATED = /enable javascript|\b(do not|don't|does not|not) (use|need|require|looking)|no .{0,20}(experience )?(needed|required)/i;
/** "Location: Lahore" and similar labelled lines. */
export const LABEL = /(?:^|\n)\s*(?:job |work |office )?(location|city|workplace|work ?(?:mode|type|setup|set-up|arrangement|model)|workplace type|location type|job type|type|(?:minimum |required |years of )?experience(?: required| level)?)\s*[:\-–]?\s*\n?\s*([^\n]{2,90})/gi;

/** Remote work: clear statements, stricter ones for long lines, lines that only say "remote", and mentions that mean something else. */
export const REMOTE = /(fully|100 ?%|permanent(ly)?|completely|entirely|is|be|work(ing)?) remote(ly)?\b(?! (support|access|site|team|client|sens|monitor|management|server|desktop|proposal|customer))|\bremote[- ]?(position|role|job|opportunity|work\b(?! ?(order|site))|working|first|based|full[- ]?time|part[- ]?time|contract|internship|\(|\/|·|\||,|-|–)|(job type|location|work ?place|work ?mode|work ?type|work location|type|setup|arrangement)\s*[:\-–]?\s*(fully |100% )?remote\b|full[- ]?time[ ,\/·|-]+remote|part[- ]?time[ ,\/·|-]+remote|work from home (job|position|role|opportunity)|\(remote\)|work environment\s*:\s*remote|[\/·|]\s*remote\b(?! (support|access|monitor|site))|\bremote (within|in|from) |work from anywhere|anywhere in pakistan|from anywhere/i;
export const REMOTE_STRICT = /(fully|100 ?%|completely|full[- ]?time|part[- ]?time|permanent) remote\b(?! work(ing)? (experience|options))|\bremote (position|role|job|opportunity|contract|internship)|(location|work ?mode|job type|employment type|work type|workplace|work environment)\s*[:\-–]\s*(fully )?remote\b|\(remote\)|remote[ ,(·–-]+pakistan|work from home (job|position|role)/i;
export const REMOTE_ALONE = /^\W*(remote|work from home|wfh)\W*$|^\W*((full|part)[- ]?time|contract|permanent|remote|internship|pakistan|lahore|karachi|islamabad|pk|[·•|,\/()\s–-])*\bremote\b((full|part)[- ]?time|contract|permanent|internship|pakistan|lahore|karachi|islamabad|pk|[·•|,\/()\s–-])*\W*$/i;
export const REMOTE_OTHER = /remote (support|access|sens|monitor|management|server|desktop|proposal|site|sandbox|tool|assist|troubleshoot|config|customer|client|team member)|remote,? (and|or) on-?site support|on-?site.{0,12}remote.{0,12}hybrid|hybrid.{0,12}remote.{0,12}on-?site|remote.{0,12}hybrid.{0,12}on-?site|remote.{0,12}on-?site.{0,12}hybrid|remote work is not|not (a )?remote|no remote|remote (is )?not|select|choose|preferred work|^\W*remote positions\W*$/i;
export const REMOTE_SOMETIMES = /remote work (options?|flexib)|remote[- ]?(work )?(days?|fridays)|(fridays?|days?)\W{0,6}remote|occasional(ly)? remote|remote work experience|option(al)? (to work )?remote|flexible remote/i;
export const REMOTE_OR_OFFICE = /on-?site (or|\/) remote|remote (or|\/) on-?site|remote ?\/ ?hybrid|hybrid ?\/ ?remote|\(hybrid\) or remote|hybrid or remote|remote or hybrid|remote \([^)]{0,30}\) or on-?site/i;
/** The post is limited to people living somewhere else. */
export const ONLY_ELSEWHERE = /(must|should|need to) (be )?(based|located|reside|live|living|residing)[^.\n]{0,20} (in|within) (the )?(us\b|u\.s\.|usa|united states|uk\b|united kingdom|canada|europe|eu\b|australia|uae|india)|(authori[sz]ed|eligible|right) to work in (the )?(us\b|u\.s\.|usa|united states|uk\b|united kingdom|canada|australia)|(us|uk|canadian) (citizens?|residents?) only|(us|usa|uk|eu)[- ]only/i;
export const AWAY = /\b(sydney|melbourne|australia|dubai|uae|abu dhabi|riyadh|saudi|ksa|qatar|london|uk|united kingdom|usa?|united states|new york|california|texas|canada|toronto|india|berlin|germany|egypt|philippines|sharjah)\b/i;
