import { useEffect } from "react";

const UNDO_MS = 10_000;
const INFO_MS = 4_000;

export interface Notice { text: string; undo?: () => Promise<void> }

/** Kurze Meldung, meist mit „Rückgängig“; verschwindet nach 10 Sekunden, ohne „Rückgängig“ nach 4, eine neue Meldung beginnt von vorn. */
export function Snackbar({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onClose, notice.undo ? UNDO_MS : INFO_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice) return null;
  const { undo } = notice;
  return (
    <div className="snackbar" role="status">
      <span>{notice.text}</span>
      {undo && <button onClick={() => void undo().then(onClose)}>Rückgängig</button>}
    </div>
  );
}
