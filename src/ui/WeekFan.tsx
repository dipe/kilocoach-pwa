import { type FanSegment, WEEKDAYS_SHORT, fanWedges } from "../domain/weeks";

const CENTER = { x: 70, y: 74 };
const OUTER = 54;
const INNER = 23;
const WEDGES = fanWedges(WEEKDAYS_SHORT.length);

function point(radius: number, degrees: number): string {
  const a = (degrees * Math.PI) / 180;
  return `${(CENTER.x + radius * Math.cos(a)).toFixed(2)} ${(CENTER.y + radius * Math.sin(a)).toFixed(2)}`;
}

const wedgePath = ({ start, sweep }: { start: number; sweep: number }, outer: number) =>
  `M${point(INNER, start)}L${point(outer, start)}A${outer} ${outer} 0 0 1 ${point(outer, start + sweep)}L${point(INNER, start + sweep)}A${INNER} ${INNER} 0 0 0 ${point(INNER, start)}Z`;

/** Halbkreis Mo–So: je Tag von innen nach außen gefüllt, offene Tage nur als Umriss, heute mit dickem Rand. Die Werte nennt der Aufrufer als Text. */
export function WeekFan({ segments }: { segments: FanSegment[] }) {
  return (
    <svg className="fan" viewBox="0 0 140 77" aria-hidden="true">
      {segments.map(({ tone, fill, isToday }, i) => {
        const wedge = WEDGES[i]!;
        const [x, y] = point(OUTER + 9, wedge.start + wedge.sweep / 2).split(" ");
        return (
          <g key={i} className={isToday ? "today" : undefined}>
            {tone && <path className={`fill ${tone}`} d={wedgePath(wedge, INNER + (OUTER - INNER) * fill)} />}
            <path className="outline" d={wedgePath(wedge, OUTER)} />
            <text x={x} y={y}>{WEEKDAYS_SHORT[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}
