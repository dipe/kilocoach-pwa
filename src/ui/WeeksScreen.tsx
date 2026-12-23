// Wochenauswertung: Soll und Ist seit dem Start, darunter eine Karte je Woche mit Tagesleiste und Plaketten. Portiert aus feature-dashboard/weeks.

import { useLiveQuery } from "dexie-react-hooks";
import { loadSettings } from "../data/db";
import { loadDaySummaries } from "../data/days";
import type { CumulativeSummary, WeekSummary } from "../domain/balance";
import { formatKcal } from "../domain/format";
import { type DayCell, type WeekCard, WEEKDAYS_LONG, WEEKDAYS_SHORT, cellTone, formatWeekPeriod, weeksState } from "../domain/weeks";
import { hrefTo, useToday } from "./hooks";

export function WeeksScreen() {
  const today = useToday();
  const data = useLiveQuery(async () => {
    const startDate = (await loadSettings())?.startDate;
    const days = startDate ? await loadDaySummaries(startDate, today, today) : [];
    return { state: startDate && days.length > 0 ? weeksState(days, startDate, today) : null };
  }, [today]);
  if (!data) return null;
  if (!data.state) return <p className="card">Für die Auswertung fehlt noch ein Gewicht.</p>;
  return (
    <>
      <Cumulative {...data.state.cumulative} />
      {data.state.weeks.map((week) => <Week key={week.from} week={week} />)}
    </>
  );
}

function Cumulative({ closedDays, soll, ist, differenz }: CumulativeSummary) {
  return (
    <section className="card week-card">
      <h2>Seit Start</h2>
      {closedDays === 0 ? <p>Noch keine abgeschlossenen Tage</p> : (
        <>
          <p>Soll: {formatKcal(soll)}</p>
          <p>Ist: {formatKcal(ist)}</p>
          <p>
            Differenz zum Plan {formatKcal(differenz, true)}
            {differenz > 0 && " (weniger Defizit als geplant)"}{differenz < 0 && " (mehr Defizit als geplant)"}
          </p>
        </>
      )}
    </section>
  );
}

function Week({ week: { summary, from, to, cells, tended, slightlyNegative, goalDays } }: { week: WeekCard }) {
  return (
    <section className="card week-card">
      <h2>KW {summary.week.week} · {formatWeekPeriod(from, to)}</h2>
      <p>{summaryLine(summary)}</p>
      <ul className="strip">{cells.map((cell, i) => <Cell key={cell.date} cell={cell} weekday={i} />)}</ul>
      {(tended || slightlyNegative || goalDays > 0) && (
        <p className="badges">
          {tended && <span className="badge">Woche gepflegt</span>}
          {slightlyNegative && <span className="badge">Leicht im Minus</span>}
          {goalDays > 0 && <span className="badge">{goalDays}× Tagesziel</span>}
        </p>
      )}
    </section>
  );
}

function summaryLine({ avgBalance, sumBalance, closedDays, daysInWeek }: WeekSummary): string {
  const days = `${closedDays} von ${daysInWeek} ${daysInWeek === 1 ? "Tag" : "Tagen"}`;
  if (avgBalance === null || sumBalance === null) return `zu wenig Daten · ${days}`;
  return `⌀ ${formatKcal(avgBalance, true)}/Tag · Summe ${formatKcal(sumBalance, true)} · ${days}`;
}

function Cell({ cell: { date, phase, kind, kcal }, weekday }: { cell: DayCell; weekday: number }) {
  const number = formatKcal(kcal, true, false);
  const text = { empty: "", open: "·", balanced: "±0", deficit: number, surplus: number, very_large_deficit: number, invalid: `${number}!` }[kind];
  const amount = formatKcal(Math.abs(kcal));
  const spoken = {
    empty: "", open: ", nichts eingetragen", balanced: ", ausgeglichen", deficit: `, Defizit ${amount}`, surplus: `, Überschuss ${amount}`,
    very_large_deficit: `, sehr großes Defizit ${amount}`, invalid: ", ungültig",
  }[kind];
  const label = `${WEEKDAYS_LONG[weekday]}${spoken}`;
  const content = <><small>{WEEKDAYS_SHORT[weekday]}</small><span className={cellTone(kind)}>{text}</span></>;
  return phase === "past"
    ? <li><a href={hrefTo("tagescheck", { tag: date })} aria-label={label}>{content}</a></li>
    : <li aria-label={label}>{content}</li>;
}
