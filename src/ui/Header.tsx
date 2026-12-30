import { FileUser, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { SITE_NAME } from "../core/site";
import { plainClick } from "./links";
import { currentTheme, setTheme } from "./theme";

/** Switches between light and dark and remembers the choice. */
export const ThemeButton = () => {
  const [theme, set] = useState(currentTheme);
  const next = theme === "dark" ? "light" : "dark";
  return <button type="button" className="round" aria-label={`Use ${next} colours`} onClick={() => { setTheme(next); set(next); }}>{theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}</button>;
};

export const Header = ({ hasCv, onCv, onAi, onAbout, onHome }: { hasCv: boolean; onCv: () => void; onAi: () => void; onAbout: () => void; onHome: () => void }) => (
  <header className="wrap head">
    <a className="name" href="/" onClick={plainClick(onHome)}>{SITE_NAME}</a>
    <a className="head-link" href="/about" onClick={plainClick(onAbout)}>Why this exists</a>
    <a className="head-link" href="/ai" onClick={plainClick(onAi)}>For AI agents</a>
    <ThemeButton />
    <button type="button" className={hasCv ? "pill on" : "pill"} onClick={onCv}><FileUser size={19} />{hasCv ? "Your CV" : "Match my CV"}</button>
  </header>
);
