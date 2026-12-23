// Symbole als Inline-SVG (Strichzeichnung, 24er-Raster).

import type { OriginKind } from "../domain/intake";

const PATHS = {
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  delete: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  add: "M12 5v14M5 12h14",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  barcode: "M4 6v12M8 6v12M11 6v12M15 6v12M17 6v12M20 6v12",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  unlock: "M6 11h12v9H6zM8.5 11V7a3.5 3.5 0 0 1 6.8-1.2",
  note: "M6 3h9l4 4v14H6zM9 11h7M9 15h7",
  drink: "M6 4h12l-2 16H8zM7 10h10",
  flame: "M12 2c0 0-6 6-6 12a6 6 0 0 0 12 0c0-2.2-1-4-2.2-5.4-.3 1.4-1.1 2.4-2.1 2.9.5-3.1-.5-6.9-1.7-9.5z",
  flag: "M7 21V4h11l-2.5 5 2.5 5H7",
};

export function Icon({ name, filled = false }: { name: keyof typeof PATHS; filled?: boolean }) {
  return <svg className={filled ? "filled" : undefined} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}

const ORIGINS: Record<OriginKind, { icon: keyof typeof PATHS; label: string }> = {
  PHOTO: { icon: "camera", label: "Foto-Eintrag" },
  BARCODE: { icon: "barcode", label: "Per Barcode erfasst" },
  MANUAL: { icon: "note", label: "Manuell erfasst" },
  DRINK: { icon: "drink", label: "Getränk" },
};
/** Herkunftssymbol vor einem Eintrag oder Gericht (D-113). */
export const OriginIcon = ({ kind }: { kind: OriginKind }) => (
  <span className="origin" role="img" aria-label={ORIGINS[kind].label}><Icon name={ORIGINS[kind].icon} /></span>
);

/** Stern zum Umschalten eines Favoriten. */
export function StarButton({ name, favorite, onToggle }: { name: string; favorite: boolean; onToggle: () => void }) {
  return (
    <button className="icon" aria-pressed={favorite} aria-label={`${name}: Favorit`} onClick={onToggle}><Icon name="star" filled={favorite} /></button>
  );
}
