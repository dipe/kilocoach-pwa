import { useLiveQuery } from "dexie-react-hooks";
import { backupDueDays, lastExportAt } from "../data/backup";
import type { Profile } from "../domain/model";
import { deviceZone, logicalDayOf } from "../domain/time";
import { useToday } from "./hooks";

/** Hinweis auf der Startseite, wenn zu lange keine Sicherung exportiert wurde. Gibt es im Original nicht. */
export function BackupReminder({ profile }: { profile: Profile }) {
  const today = useToday();
  const last = useLiveQuery(async () => (await lastExportAt()) ?? null);
  if (last === undefined) return null;
  const days = backupDueDays(last === null ? null : logicalDayOf(last, deviceZone()), today, profile.createdDate);
  if (days === null) return null;
  return (
    <p className="card">
      {last === null ? "Du hast noch keine Sicherung exportiert." : `Deine letzte Sicherung ist ${days} Tage alt.`}{" "}
      <a href="#/mehr/einstellungen">Jetzt sichern</a>
    </p>
  );
}
