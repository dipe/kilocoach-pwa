import { useRef } from "react";
import { formatDate } from "../domain/format";
import { type LogicalDate, minusDays, plusDays } from "../domain/time";
import { type SelectedDay, hrefTo } from "./hooks";

/** Datumszeile ‹ Heute, 22.12.2026 ›; ein Tipp auf das Datum öffnet den Kalender des Browsers. Grenzen: Starttag bis heute. `checkLink` führt zum Tagescheck des Tages. */
export function DayNavigator({ date, min, today, onChange, checkLink = false }: SelectedDay & { checkLink?: boolean }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="day">
      <div>
        <button className="icon arrow" aria-label="Voriger Tag" disabled={min !== null && date <= min} onClick={() => onChange(minusDays(date, 1))}>‹</button>
        <span className="grow">
          <button aria-label={`Datum wählen, ${date === today ? "Heute, " : ""}${formatDate(date)}`} onClick={() => picker.current?.showPicker()}>
            {date === today && "Heute, "}{formatDate(date)}
          </button>
          <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" value={date} min={min ?? undefined} max={today}
            onChange={(e) => {
              // Leer (Kalender: „Löschen“) oder außerhalb der Grenzen bleibt der Tag, wie er ist.
              const day = e.target.value as LogicalDate;
              if (day && day <= today && (min === null || day >= min)) onChange(day);
            }} />
        </span>
        <button className="icon arrow" aria-label="Nächster Tag" disabled={date >= today} onClick={() => onChange(plusDays(date, 1))}>›</button>
      </div>
      {checkLink && <a href={hrefTo("tagescheck", { tag: date === today ? null : date })}>Tagescheck</a>}
    </div>
  );
}
