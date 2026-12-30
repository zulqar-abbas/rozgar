import { X } from "lucide-react";
import type { Found } from "../core/search";

/** Shows how the typed text was understood. Each piece can be taken out with one tap, so a wrong guess is easy to undo. */
export const Reading = ({ read, notes, onChange }: Pick<Found, "read" | "notes"> & { onChange: (q: string) => void }) => {
  if (read.length < 2 && notes.length === 0) return null;
  return (
    <div className="reading">
      {read.length > 0 && <p id="reading">Looking for</p>}
      <ul className="chips" aria-labelledby="reading">
        {read.map((r, i) => <li key={`${r.label}-${i}`}><button type="button" className="chip" aria-label={`Remove ${r.label} from the search`} onClick={() => onChange(r.without)}>{r.label}<X size={14} strokeWidth={2.6} aria-hidden="true" /></button></li>)}
      </ul>
      {notes.length > 0 && <p className="why" role="status">{notes.join(" ")}</p>}
    </div>
  );
};
