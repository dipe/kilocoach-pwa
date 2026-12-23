// Startseite: Hinweise (offene Vortage, Gewicht, Sicherung), Wochenfächer und Tagesringe, Streak, Schnellzugriffe.

import { useLiveQuery } from "dexie-react-hooks";
import { loadDaySummaries } from "../data/days";
import { db, loadSettings } from "../data/db";
import { balanceTone, dashboardState, type DashboardState, daySweeps } from "../domain/dashboard";
import { formatKcal } from "../domain/format";
import type { Profile } from "../domain/model";
import { streakCard } from "../domain/streak";
import { mondayOf, weekNumberSinceStart } from "../domain/time";
import { weightReminderDueDays } from "../domain/weight";
import { type FanSegment, byDate, dayCells, fanSegments } from "../domain/weeks";
import { BackupReminder } from "./BackupReminder";
import { WithHelp } from "./Manual";
import { Ring } from "./Ring";
import { StreakCard } from "./StreakCard";
import { WeekFan } from "./WeekFan";
import { PAGE_HELP } from "./help";
import { hrefTo, useToday } from "./hooks";

export function DashboardScreen({ profile }: { profile: Profile }) {
  const today = useToday();
  const data = useLiveQuery(async () => {
    const startDate = (await loadSettings())?.startDate ?? null;
    return {
      startDate,
      // Die Serie kann bis zum Starttag zurückreichen.
      days: await loadDaySummaries(startDate ?? today, today, today),
      lastWeight: (await db.weights.orderBy("logicalDate").last())?.logicalDate ?? null,
    };
  }, [today]);
  if (!data) return null;

  const { startDate } = data;
  const state = startDate && dashboardState(data.days, today, startDate);
  const streak = state && streakCard(data.days, today, startDate);
  const segments = state && fanSegments(
    dayCells(mondayOf(state.week.week), byDate(data.days), startDate, today), state.today.balance, state.nothingLogged, state.today.targetDeficit,
  );
  const weightDays = weightReminderDueDays(data.lastWeight, today, profile.createdDate);
  return (
    <>
      <WithHelp about="Start" section={PAGE_HELP[""]}><h1>{startDate ? `Woche ${weekNumberSinceStart(startDate, today)}` : "Start"}</h1></WithHelp>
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
      {state && segments ? <Gauges {...state} segments={segments} /> : <p className="card">Für die Bilanz fehlt noch ein Gewicht.</p>}
      {streak && <StreakCard {...streak} />}
      <nav className="card quick" aria-label="Eintragen">
        <a className="button" href="#/mahlzeiten">Mahlzeit</a>
        <a className="button" href="#/aktivitaeten">Aktivität</a>
        <a className="button" href={hrefTo("mahlzeiten", { reiter: "getraenke" })}>Getränk</a>
        <a className="button" href="#/tagescheck">Tagescheck</a>
      </nav>
    </>
  );
}

function Gauges({ today, activityKcal, nothingLogged, week, segments }: DashboardState & { segments: FanSegment[] }) {
  const { balance, intakeKcal, tdee } = today;
  const sweeps = daySweeps(intakeKcal, tdee, activityKcal);
  return (
    <section className="card gauges">
      <a className="fan-link" href="#/wochen">
        <h2>Diese Woche</h2>
        <WeekFan segments={segments} />
        <p className={week.avgBalance === null ? "week" : `week number ${balanceTone(week.avgBalance, false)}`}>
          {week.avgBalance === null ? "zu wenig Daten" : `⌀ ${formatKcal(week.avgBalance, true, false)}`}
        </p>
        <p className="muted">KW {week.week.week} · {week.closedDays} von {week.daysInWeek} {week.daysInWeek === 1 ? "Tag" : "Tagen"}</p>
      </a>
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
