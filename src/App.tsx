// App-Hülle: fünf Tabs wie im Original (Start, Mahlzeiten, Aktivitäten, Gewicht, Mehr), Update-Hinweis des Service Workers
// und dauerhafter Speicher. Die Bildschirme selbst folgen in Phase 4; bis dahin zeigen die Tabs Platzhalter.

import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { requestPersistentStorage } from "./data/db";
import { seedIfEmpty } from "./data/seed";
import { deviceZone, logicalDayOf } from "./domain/time";

type Tab = "start" | "intake" | "activity" | "weight" | "more";
const TABS: { id: Tab; label: string }[] = [
  { id: "start", label: "Start" },
  { id: "intake", label: "Mahlzeiten" },
  { id: "activity", label: "Aktivitäten" },
  { id: "weight", label: "Gewicht" },
  { id: "more", label: "Mehr" },
];

export function App() {
  const [tab, setTab] = useState<Tab>("start");
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW();

  useEffect(() => {
    void seedIfEmpty();
    void requestPersistentStorage().then(setPersisted);
  }, []);

  const today = logicalDayOf(Date.now(), deviceZone());

  return (
    <div className="app">
      <header className="top">Kilocoach</header>
      {needRefresh && (
        <div className="banner">
          Eine neue Version ist da. <button onClick={() => void updateServiceWorker(true)}>Neu laden</button>
        </div>
      )}
      {persisted === false && (
        <div className="banner warn">
          Der Browser hat dauerhaften Speicher nicht zugesagt. Installiere die App und sichere regelmäßig (Mehr → Einstellungen → Daten).
        </div>
      )}
      <main className="content">
        <h1>{TABS.find((t) => t.id === tab)!.label}</h1>
        <p className="muted">Logischer Tag: {today}</p>
        <p className="muted">Dieser Bildschirm kommt in Phase 4.</p>
      </main>
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={t.id === tab ? "active" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
