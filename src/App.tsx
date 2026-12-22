// App-Hülle: Onboarding, solange kein Profil existiert, danach fünf Tabs wie im Original. Dazu Update-Hinweis und dauerhafter Speicher.
// Noch nicht gebaute Bildschirme zeigen einen Platzhalter.

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { db, requestPersistentStorage } from "./data/db";
import { seedIfEmpty } from "./data/seed";
import type { Profile } from "./domain/model";
import { Onboarding } from "./ui/Onboarding";
import { ProfileScreen } from "./ui/ProfileScreen";
import { WeightScreen } from "./ui/WeightScreen";
import { useRoute } from "./ui/hooks";

const TABS = [
  { path: "", label: "Start" },
  { path: "mahlzeiten", label: "Mahlzeiten" },
  { path: "aktivitaeten", label: "Aktivitäten" },
  { path: "gewicht", label: "Gewicht" },
  { path: "mehr", label: "Mehr" },
];

export function App() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW();
  // undefined = lädt noch, null = kein Profil
  const profile = useLiveQuery(async () => (await db.profile.toCollection().first()) ?? null);

  useEffect(() => {
    void seedIfEmpty();
    void requestPersistentStorage().then(setPersisted);
  }, []);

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
          Der Browser hat dauerhaften Speicher nicht zugesagt. Installiere die App, damit deine Daten nicht gelöscht werden.
        </div>
      )}
      {profile === null && <Onboarding />}
      {profile && <Home profile={profile} />}
    </div>
  );
}

function Home({ profile }: { profile: Profile }) {
  const route = useRoute();
  const tab = TABS.find((t) => t.path === route.split("/")[0]) ?? TABS[0]!;
  return (
    <>
      <main className="content">
        {route === "mehr/profil" ? (
          <>
            <a className="back" href="#/mehr">‹ Mehr</a>
            <h1>Profil</h1>
            <ProfileScreen profile={profile} />
          </>
        ) : (
          <>
            <h1>{tab.label}</h1>
            {tab.path === "mehr" ? (
              <nav className="card menu" aria-label="Mehr"><a href="#/mehr/profil">Profil</a></nav>
            ) : tab.path === "gewicht" ? (
              <WeightScreen />
            ) : (
              <p className="muted">Dieser Bildschirm ist noch nicht gebaut.</p>
            )}
          </>
        )}
      </main>
      <nav className="tabs" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <a key={t.path} href={`#/${t.path}`} aria-current={t === tab ? "page" : undefined}>{t.label}</a>
        ))}
      </nav>
    </>
  );
}
