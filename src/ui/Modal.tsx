import { useEffect, useRef, type ReactNode } from "react";

/** A centred dialog, or a sheet from the bottom on a phone. Escape and a click outside close it, and focus returns to what opened it. */
export const Modal = ({ labelledBy, onClose, children }: { labelledBy: string; onClose: () => void; children: ReactNode }) => {
  const ref = useRef<HTMLDialogElement>(null);
  /** Where the press began: selecting text and letting go outside must not close the box. */
  const pressed = useRef<EventTarget | null>(null);
  useEffect(() => {
    const opener = document.activeElement;
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    document.documentElement.classList.add("locked");
    return () => {
      document.documentElement.classList.remove("locked");
      dialog?.close();
      // React has already taken the dialog out of the page here, so the browser cannot return focus by itself.
      // The opener can be gone too, for example "Change" after the CV was removed. The CV button in the header is always there.
      const back = opener instanceof HTMLElement && opener.isConnected && opener !== document.body ? opener : document.querySelector<HTMLElement>(".head .pill");
      back?.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-labelledby={labelledBy} onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }} onPointerDown={(e) => { pressed.current = e.target; }} onClick={(e) => { if (e.target === e.currentTarget && pressed.current === e.currentTarget) onClose(); }}>
      <div className="modal-in">{children}</div>
    </dialog>
  );
};
