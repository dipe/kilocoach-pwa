// Tagescheck: Bilanz eines Tages mit Mahlzeiten, Aktivitäten und Getränken zum Nachsehen und Nachtragen. Abgeschlossen wird von selbst um 03:00 (D-81).

import { useLiveQuery } from "dexie-react-hooks";
import type { ReactNode } from "react";
import { loadDaySummaries } from "../data/days";
import { db } from "../data/db";
import { activityRows } from "../domain/activity";
import type { DaySummary } from "../domain/balance";
import { balanceSweeps, balanceTone } from "../domain/dashboard";
import { formatKcal } from "../domain/format";
import { drinkRows, sumKcal } from "../domain/intake";
import { UNKNOWN_TYPE } from "./ActivitiesScreen";
import { DayNavigator } from "./DayNavigator";
import { DrinkCards, useDrinkHistory } from "./DrinksTab";
import { Ring } from "./Ring";
import { hrefTo, useSelectedDay } from "./hooks";

export function DayCheckScreen() {
  const day = useSelectedDay();
  const drinks = useDrinkHistory();
  const date = day?.date;
  const today = day?.today;
  const data = useLiveQuery(async () => date && today && {
    // Beim Tageswechsel bleibt kurz der vorige Tag stehen; alles unter der Datumszeile richtet sich nach diesem Datum.
    date,
    summary: (await loadDaySummaries(date, date, today))[0],
    entries: await db.intake.where("logicalDate").equals(date).sortBy("timestamp"),
    activities: await db.activities.where("logicalDate").equals(date).toArray(),
    activityTypes: await db.activityTypes.toArray(),
    drinkTypes: await db.drinkTypes.toArray(),
  }, [date, today]);
  if (!day || !data) return null;

  const { summary, entries } = data;
  const tag = data.date === day.today ? undefined : data.date;
  const meals = entries.filter((e) => e.source !== "DRINK");
  const activities = activityRows(data.activities.filter((a) => !a.excluded), data.activityTypes, summary?.bmr ?? null);
  const { rows } = drinkRows(data.drinkTypes, entries, Object.keys(drinks.of(data.date)));
  const mealsHref = hrefTo("mahlzeiten", { tag });
  const activitiesHref = hrefTo("aktivitaeten", { tag });
  return (
    <>
      <DayNavigator {...day} />
      {summary ? <Header summary={summary} /> : <p className="card">Für die Bilanz fehlt noch ein Gewicht.</p>}

      <h2 className="sum">Mahlzeiten: {formatKcal(sumKcal(meals))}</h2>
      <Rows>{meals.map((e) => <Row key={e.id} href={mealsHref} name={e.name} value={formatKcal(e.kcal)} />)}</Rows>
      <a className="button outlined full" href={mealsHref}>Mahlzeit ergänzen</a>

      <h2 className="sum">Aktivitäten{summary && `: ${formatKcal(Math.round(summary.activityKcal))}`}</h2>
      <Rows>{activities.rows.map(({ entry, type }) => (
        <Row key={entry.id} href={activitiesHref} name={type?.name ?? UNKNOWN_TYPE} value={`${entry.durationMin} min`} />
      ))}</Rows>
      <a className="button outlined full" href={activitiesHref}>Aktivität ergänzen</a>

      <h2 className="sum">Getränke: {formatKcal(sumKcal(entries) - sumKcal(meals))}</h2>
      {rows.length === 0 && <p className="muted">Keine Einträge</p>}
      <DrinkCards date={data.date} rows={rows} history={drinks} />
      <a className="button outlined full" href={hrefTo("mahlzeiten", { tag, reiter: "getraenke" })}>Getränk ergänzen</a>

      {summary && <p className="muted status">{statusText(summary, data.date === day.today)}</p>}
    </>
  );
}

function statusText({ status }: DaySummary, isToday: boolean): string {
  if (status === "INVALID") return "Ungültig (zählt nicht)";
  if (status === "CLOSED") return "Zählt in der Auswertung";
  return isToday ? "Heute – zählt ab 03:00" : "Ohne Einträge – zählt nicht";
}

function Header({ summary: { balance, intakeKcal, tdee, minIntake, status } }: { summary: DaySummary }) {
  const invalid = status === "INVALID";
  const sweeps = balanceSweeps(intakeKcal, tdee);
  return (
    <section className="card check-head">
      <Ring outer={[{ length: sweeps.intake, color: "intake" }]} inner={[{ length: sweeps.surplus, color: "surplus" }]}
        label={`Bilanz ${formatKcal(balance, true)}, Zufuhr ${formatKcal(intakeKcal)} von ${formatKcal(tdee)}`}>
        <strong className={balanceTone(balance, invalid)}>{formatKcal(balance, true, false)}</strong>
        <small>kcal Bilanz</small>
      </Ring>
      <dl className="values">
        <dt>Zufuhr</dt><dd>{formatKcal(intakeKcal)}</dd>
        <dt>Verbrauch</dt><dd>{formatKcal(tdee)}</dd>
      </dl>
      {invalid && (
        <p>
          Die Zufuhr ({formatKcal(intakeKcal)}) liegt unter der Mindestzufuhr von {formatKcal(minIntake)}. Der Tag zählt nicht in Auswertung und Prognose.
          Du kannst jederzeit etwas ergänzen.
        </p>
      )}
    </section>
  );
}

const Rows = ({ children }: { children: ReactNode[] }) =>
  children.length === 0 ? <p className="muted">Keine Einträge</p> : <ul className="card list plain-rows">{children}</ul>;

const Row = ({ href, name, value }: { href: string; name: string; value: string }) => (
  <li><a className="row" href={href}><span className="grow">{name}</span><span className="value">{value}</span></a></li>
);
