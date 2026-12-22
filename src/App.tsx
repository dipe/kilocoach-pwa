// App-Hülle: Onboarding, solange kein Profil existiert, danach fünf Tabs wie im Original. Dazu Update-Hinweis und dauerhafter Speicher.
// Noch nicht gebaute Bildschirme zeigen einen Platzhalter.

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { db, requestPersistentStorage } from "./data/db";
import { seedIfEmpty } from "./data/seed";
import type { Profile } from "./domain/model";
import { BackupReminder } from "./ui/BackupReminder";
import { Onboarding } from "./ui/Onboarding";
import { ProfileScreen } from "./ui/ProfileScreen";
import { SettingsScreen } from "./ui/SettingsScreen";
import { WeightScreen } from "./ui/WeightScreen";
import { useRoute } from "./ui/hooks";

const TABS = [
  { path: "", label: "Start" },
  { path: "mahlzeiten", label: "Mahlzeiten" },
  { path: "aktivitaeten", label: "Aktivitäten" },
  { path: "gewicht", label: "Gewicht" },
  { path: "mehr", label: "Mehr" },
];

/** Unterseiten von „Mehr“. */
const PAGES = [
  { path: "mehr/profil", label: "Profil", render: (profile: Profile) => <ProfileScreen profile={profile} /> },
  { path: "mehr/einstellungen", label: "Einstellungen", render: () => <SettingsScreen /> },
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
          Der Browser hat dauerhaften Speicher nicht zugesagt. Installiere die App und sichere regelmäßig (Mehr → Einstellungen).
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
  const page = PAGES.find((p) => p.path === route);
  return (
    <>
      <main className="content">
        {page && <a className="back" href="#/mehr">‹ Mehr</a>}
        <h1>{page?.label ?? tab.label}</h1>
        {page ? page.render(profile) : <TabContent path={tab.path} profile={profile} />}
      </main>
      <nav className="tabs" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <a key={t.path} href={`#/${t.path}`} aria-current={t === tab ? "page" : undefined}>{t.label}</a>
        ))}
      </nav>
    </>
  );
}

function TabContent({ path, profile }: { path: string; profile: Profile }) {
  switch (path) {
    case "gewicht":
      return <WeightScreen />;
    case "mehr":
      return <nav className="card menu" aria-label="Mehr">{PAGES.map((p) => <a key={p.path} href={`#/${p.path}`}>{p.label}</a>)}</nav>;
    default:
      return (
        <>
          {path === "" && <BackupReminder profile={profile} />}
          <p className="muted">Dieser Bildschirm ist noch nicht gebaut.</p>
        </>
      );
  }
}
