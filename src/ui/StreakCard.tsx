// Karte „Streak“ der Startseite: Serie, Balken bis zur nächsten Marke, Punktkette der Woche und eine Textzeile zu gestern.

import { type StreakCard as State, daysText } from "../domain/streak";
import { WEEKDAYS_LONG, WEEKDAYS_SHORT, cellTone } from "../domain/weeks";
import { hrefTo } from "./hooks";
import { Icon } from "./icons";

export function StreakCard({ days, previous, next, progress, chain, text, tended }: State) {
  return (
    <section className="card stack streak">
      <h2>Streak</h2>
      <div className="count">
        <Icon name="flame" filled /><strong>{days}</strong><span className="grow">{days === 1 ? "Tag" : "Tage"}</span>
        {tended && <span className="badge">Woche gepflegt</span>}
      </div>
      <div className="milestones" role="img" aria-label={`Streak ${daysText(days)}, nächstes Ziel ${daysText(next)}`}>
        <span>{previous}</span>
        <span className="bar"><span style={{ width: `${progress * 100}%` }} /></span>
        <Icon name="flag" filled /><strong>{next}</strong>
      </div>
      <ul className="chain">
        {chain.map(({ date, phase, kind }, i) => {
          const dot = <><span className={`dot ${phase === "past" && kind !== "open" ? `full ${cellTone(kind)}` : kind === "open" ? "open" : phase}`} />{WEEKDAYS_SHORT[i]}</>;
          if (phase === "today") return <li key={date}><a href="#/tagescheck" aria-label={`${WEEKDAYS_LONG[i]}, heute, Tagescheck öffnen`}>{dot}</a></li>;
          if (phase !== "past") return <li key={date} aria-label={WEEKDAYS_LONG[i]}>{dot}</li>;
          return (
            <li key={date}>
              <a href={hrefTo("tagescheck", { tag: date })} aria-label={`${WEEKDAYS_LONG[i]}, ${kind === "open" ? "nichts eingetragen" : "eingetragen"}, Tagescheck öffnen`}>{dot}</a>
            </li>
          );
        })}
      </ul>
      <p>{text}</p>
    </section>
  );
}
