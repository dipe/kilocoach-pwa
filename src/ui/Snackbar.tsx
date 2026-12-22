import { useEffect } from "react";

const SNACKBAR_MS = 10_000;

export interface Notice { text: string; undo: () => Promise<void> }

/** Kurze Meldung mit „Rückgängig“; verschwindet nach 10 Sekunden, eine neue Meldung beginnt von vorn. */
export function Snackbar({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onClose, SNACKBAR_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  return (
    <div className="snackbar" role="status">
      <span>{notice.text}</span>
      <button onClick={() => void notice.undo().then(onClose)}>Rückgängig</button>
    </div>
  );
}
