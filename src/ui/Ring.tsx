import type { ReactNode } from "react";

export interface Band { length: number; color: string }

/** Ring aus zwei Spuren ab 12 Uhr; die Anteile (0 bis 1) einer Spur schließen aneinander an. Der Text in der Mitte steht auch in `label`. */
export function Ring({ outer, inner, label, children }: { outer: Band[]; inner: Band[]; label: string; children: ReactNode }) {
  return (
    <div className="ring" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <Track radius={46} bands={outer} />
        <Track radius={36} bands={inner} />
      </svg>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

function Track({ radius, bands }: { radius: number; bands: Band[] }) {
  let start = 0;
  return (
    <g fill="none" strokeWidth={8} transform="rotate(-90 50 50)">
      <circle className="track" cx={50} cy={50} r={radius} />
      {bands.map(({ length, color }) => {
        const offset = start;
        start += length;
        return length > 0 && (
          <circle key={color} cx={50} cy={50} r={radius} pathLength={1} stroke={`var(--${color})`}
            /* Ein geschlossener Ring ohne Strichmuster, sonst bleibt oben eine Naht. */
            strokeDasharray={length < 1 ? `${length} 1` : undefined} strokeDashoffset={-offset} />
        );
      })}
    </g>
  );
}
