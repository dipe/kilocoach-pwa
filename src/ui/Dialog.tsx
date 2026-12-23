import { type ReactNode, useEffect, useId, useRef } from "react";

/** Modaler Dialog; Escape und die Zurück-Geste von Android schließen ihn über onClose. Danach liegt der Fokus wieder auf dem Auslöser. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    const opener = document.activeElement;
    if (d && !d.open) d.showModal();
    // React entfernt den Dialog, ohne ihn zu schließen. Der Fokus muss deshalb von Hand zurück, sonst beginnt die Tastatur wieder oben.
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose}>
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}
