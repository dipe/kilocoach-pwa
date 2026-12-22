// Startseite: Hinweise (offene Vortage, Gewicht, Sicherung), laufende Woche und Tagesringe, Schnellzugriffe.
// Wochenfächer, Streak und Wochenliste des Originals folgen in Phase 5.

import { useLiveQuery } from "dexie-react-hooks";
import { loadDaySummaries } from "../data/days";
import { db, loadSettings } from "../data/db";
import { OPEN_DAYS_WINDOW, balanceTone, dashboardState, daySweeps, weightDueDays } from "../domain/dashboard";
import { formatKcal } from "../domain/format";
import type { Profile } from "../domain/model";
import { minusDays, weekNumberSinceStart } from "../domain/time";
import { BackupReminder } from "./BackupReminder";
import { Ring } from "./Ring";
import { hrefTo, useToday } from "./hooks";

export function DashboardScreen({ profile }: { profile: Profile }) {
  const today = useToday();
  const data = useLiveQuery(async () => ({
    startDate: (await loadSettings())?.startDate ?? null,
    days: await loadDaySummaries(minusDays(today, OPEN_DAYS_WINDOW), today, today),
    lastWeight: (await db.weights.orderBy("logicalDate").last())?.logicalDate ?? null,
  }), [today]);
  if (!data) return null;

  const { startDate } = data;
  const state = startDate && dashboardState(data.days, today, startDate);
  const weightDays = weightDueDays(data.lastWeight, today, profile.createdDate);
  return (
    <>
      <h1>{startDate ? `Woche ${weekNumberSinceStart(startDate, today)}` : "Start"}</h1>
      {state && state.openDays.length > 0 && (
        <a className="card hint" href={hrefTo("tagescheck", { tag: state.openDays[0]! })}>
          <span>{state.openDays.length === 1 ? "1 Vortag" : `${state.openDays.length} Vortage`} ohne Einträge</span><span aria-hidden="true">›</span>
        </a>
      )}
      {weightDays !== null && (
        <p className="card hint">
          <span>Letzte Messung vor {weightDays} Tagen</span><a href="#/gewicht">Gewicht eintragen</a>
        </p>
      )}
      <BackupReminder profile={profile} />
      {state ? <Gauges {...state} /> : <p className="card">Für die Bilanz fehlt noch ein Gewicht.</p>}
      <nav className="card quick" aria-label="Eintragen">
        <a className="button" href="#/mahlzeiten">Mahlzeit</a>
        <a className="button" href="#/aktivitaeten">Aktivität</a>
        <a className="button" href={hrefTo("mahlzeiten", { reiter: "getraenke" })}>Getränk</a>
        <a className="button" href="#/tagescheck">Tagescheck</a>
      </nav>
    </>
  );
}

function Gauges({ today, activityKcal, nothingLogged, week }: NonNullable<ReturnType<typeof dashboardState>>) {
  const { balance, intakeKcal, tdee } = today;
  const sweeps = daySweeps(intakeKcal, tdee, activityKcal);
  return (
    <section className="card gauges">
      <div>
        <h2>Diese Woche</h2>
        <p className={week.avgBalance === null ? "week" : `week number ${balanceTone(week.avgBalance, false)}`}>
          {week.avgBalance === null ? "zu wenig Daten" : `⌀ ${formatKcal(week.avgBalance, true, false)}`}
        </p>
        <p className="muted">KW {week.week.week} · {week.closedDays} von {week.daysInWeek} {week.daysInWeek === 1 ? "Tag" : "Tagen"}</p>
      </div>
      <a href="#/tagescheck">
        <h2>Heute</h2>
        <Ring outer={[{ length: sweeps.base, color: "base" }, { length: sweeps.activity, color: "activity" }]} inner={[{ length: sweeps.intake, color: "intake" }]}
          label={`Bilanz ${formatKcal(balance, true)}, Zufuhr ${formatKcal(intakeKcal)}, Verbrauch ${formatKcal(tdee)}, davon Aktivität ${formatKcal(activityKcal)}`}>
          <strong className={balanceTone(balance, false)}>{formatKcal(balance, true, false)}</strong>
          <small>von {formatKcal(tdee, false, false)}</small>
        </Ring>
      </a>
      {nothingLogged ? <p className="muted legend">Heute noch nichts erfasst</p> : (
        <ul className="legend">
          <li className="intake">Zufuhr {formatKcal(intakeKcal)}</li>
          <li className="base">Grundverbrauch {formatKcal(tdee - activityKcal)}</li>
          <li className="activity">Aktivität {formatKcal(activityKcal)}</li>
        </ul>
      )}
    </section>
  );
}
