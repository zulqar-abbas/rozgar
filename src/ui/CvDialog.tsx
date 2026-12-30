import { FileUp, Lock, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { areaNames, EMPTY_PROFILE, readCv, SKILL_NAMES, type Profile } from "../core/cv";
import { usable } from "./cvText";
import { Modal } from "./Modal";
import { CvError, readCvFile } from "./readFile";

interface Props { profile: Profile | null; today: string; matches: number; kinds: readonly string[]; onProfile: (p: Profile | null) => void; onClose: () => void }
const CITIES = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Hyderabad"];
const NOTHING = "We found no skills we know in that. Add a few yourself below, or try another file.";

/**
 * Takes a CV as a file or pasted text, shows what was read, and lets the person correct it.
 * The text is dropped as soon as it is read: only skills, kind of work, years and place are kept, in memory, until the tab closes.
 */
export const CvDialog = ({ profile, today, matches, kinds, onProfile, onClose }: Props) => {
  // A CV with nothing we recognise stays here as a draft. It must not reach the list, where it would hide every job.
  const [draft, setDraft] = useState<Profile | null>(profile);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [skill, setSkill] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const chips = useRef<HTMLUListElement>(null);
  const open = useRef(true);
  const id = useId();
  const read = draft !== null;

  const keep = (next: Profile): void => { setDraft(next); onProfile(usable(next) ? next : null); };
  const edit = (part: Partial<Profile>): void => keep({ ...(draft ?? EMPTY_PROFILE), ...part });
  const use = (raw: string): void => {
    const read = readCv(raw, today);
    setText("");
    setError(usable(read) ? null : NOTHING);
    keep(read);
  };
  const load = async (f: File | undefined): Promise<void> => {
    if (!f || busy) return;
    setBusy(true);
    setError(null);
    try {
      const text = await readCvFile(f);
      if (!open.current) return; // Closed while reading: the person changed their mind.
      use(text);
    } catch (e) { setError(e instanceof CvError ? e.message : "Something went wrong reading that file. Try pasting the text."); }
    setBusy(false);
    if (file.current) file.current.value = "";
  };
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    open.current = true;
    // A file dropped anywhere while this is open is read here. Otherwise the browser would leave the page to show it.
    const hover = (e: DragEvent): void => { e.preventDefault(); setOver(true); };
    const leave = (e: DragEvent): void => { if (e.relatedTarget === null) setOver(false); };
    const drop = (e: DragEvent): void => { e.preventDefault(); setOver(false); void latest.current(e.dataTransfer?.files[0]); };
    window.addEventListener("dragover", hover);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => { open.current = false; window.removeEventListener("dragover", hover); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop); };
  }, []);
  // The button that was pressed is gone after this step, so focus moves to the new heading.
  const first = useRef(true);
  useEffect(() => { if (!first.current) title.current?.focus(); first.current = false; }, [read]);

  const removeSkill = (name: string, i: number): void => {
    edit({ skills: draft?.skills.filter((x) => x !== name) ?? [] });
    requestAnimationFrame(() => { const left = chips.current?.querySelectorAll("button"); (left?.[Math.min(i, left.length - 1)] ?? title.current)?.focus(); });
  };
  /** Adds a skill once it is chosen from the list or confirmed. Not while typing: "Java" is also the start of "JavaScript". */
  const addSkill = (value: string): void => {
    const known = SKILL_NAMES.find((s) => s.toLowerCase() === value.trim().toLowerCase());
    if (!known) { setSkill(value); return; }
    if (!draft?.skills.includes(known)) edit({ skills: [...(draft?.skills ?? []), known] });
    setError(null);
    setSkill("");
  };
  const restart = (): void => { setDraft(null); setError(null); onProfile(null); };

  return (
    <Modal labelledBy={`${id}-h`} onClose={onClose}>
      <div className="modal-head">
        <h2 id={`${id}-h`} ref={title} tabIndex={-1}>{draft ? "What we read from your CV" : "Match jobs to your CV"}</h2>
        <button type="button" className="round" aria-label="Close" onClick={onClose}><X size={22} /></button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!draft && (
        <>
          <div className={over ? "dropzone over" : "dropzone"}>
            <input ref={file} id={`${id}-f`} type="file" accept=".pdf,.docx,.txt,.md" className="sr" onChange={(e) => void load(e.target.files?.[0])} />
            <label htmlFor={`${id}-f`} className="apply"><FileUp size={24} aria-hidden="true" /><span aria-live="polite">{busy ? "Reading your CV…" : "Choose your CV"}</span></label>
            <p>PDF, Word or text, up to 10 MB. You can also drop the file on this page.</p>
          </div>
          <label className="paste" htmlFor={`${id}-t`}>Or paste the text</label>
          <textarea id={`${id}-t`} rows={5} spellCheck={false} autoComplete="off" placeholder="Your CV, or just your skills, years and city" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="button" className="pill" disabled={text.trim().length < 10} onClick={() => use(text)}>Find my matches</button>
        </>
      )}
      {draft && (
        <>
          <h3 id={`${id}-s`}>Skills. Tap one to remove it.</h3>
          <ul className="chips" ref={chips} aria-labelledby={`${id}-s`}>{draft.skills.map((s, i) => <li key={s}><button type="button" className="chip has" aria-label={`Remove ${s}`} onClick={() => removeSkill(s, i)}>{s}<X size={14} strokeWidth={2.6} aria-hidden="true" /></button></li>)}</ul>
          <form className="add" onSubmit={(e) => { e.preventDefault(); addSkill(skill); }}>
            <input className="find" list={`${id}-l`} value={skill} placeholder="Add a skill" aria-label="Add a skill" autoComplete="off" onChange={(e) => {
              // Picking from the list arrives as a replacement, or without a type. Everything else is typing.
              const how = (e.nativeEvent as InputEvent).inputType;
              if (how === undefined || how === "insertReplacementText") addSkill(e.target.value); else setSkill(e.target.value);
            }} />
            <button type="submit" className="save">Add</button>
          </form>
          <datalist id={`${id}-l`}>{SKILL_NAMES.filter((s) => !draft.skills.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
          <div className="fields">
            <label htmlFor={`${id}-k`}>Kind of work
              <select id={`${id}-k`} value={draft.fields[0] ?? ""} onChange={(e) => { setError(null); edit({ fields: e.target.value ? [e.target.value] : [] }); }}><option value="">Any</option>{kinds.map((k) => <option key={k}>{k}</option>)}</select>
            </label>
            <label htmlFor={`${id}-y`}>Years of experience
              <input id={`${id}-y`} type="number" inputMode="numeric" min={0} max={45} value={draft.years ?? ""} onChange={(e) => edit({ years: e.target.value === "" ? null : Math.min(45, Math.max(0, Math.round(Number(e.target.value)))) })} />
            </label>
            <label htmlFor={`${id}-c`}>Your city
              <select id={`${id}-c`} value={draft.city ?? ""} onChange={(e) => edit({ city: e.target.value || null, area: null })}><option value="">Any</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            {draft.city && areaNames(draft.city).length > 0 && (
              <label htmlFor={`${id}-a`}>Your area
                <select id={`${id}-a`} value={draft.area ?? ""} onChange={(e) => edit({ area: e.target.value || null })}><option value="">Any</option>{areaNames(draft.city).map((a) => <option key={a}>{a}</option>)}</select>
              </label>
            )}
          </div>
          <div className="modal-foot">
            <button type="button" className="apply" disabled={!usable(draft)} onClick={onClose}>{usable(draft) ? `See ${matches.toLocaleString("en-US")} ${matches === 1 ? "match" : "matches"}` : "Add a skill first"}</button>
            <button type="button" className="save" onClick={restart}>Remove my CV</button>
          </div>
        </>
      )}
      <p className="private"><Lock size={17} aria-hidden="true" />Your CV is read inside this browser tab. It is never uploaded or saved, and closing the tab forgets it.</p>
    </Modal>
  );
};
