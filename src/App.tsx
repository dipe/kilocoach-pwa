// App-Hülle: Onboarding, solange kein Profil existiert, danach fünf Tabs wie im Original. Dazu Update-Hinweis und dauerhafter Speicher.

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { db, requestPersistentStorage } from "./data/db";
import { seedIfEmpty } from "./data/seed";
import type { Profile } from "./domain/model";
import { ActivitiesScreen } from "./ui/ActivitiesScreen";
import { DashboardScreen } from "./ui/DashboardScreen";
import { DayCheckScreen } from "./ui/DayCheckScreen";
import { ManualScreen, WithHelp } from "./ui/Manual";
import { MealsScreen } from "./ui/MealsScreen";
import { Onboarding } from "./ui/Onboarding";
import { ProfileScreen } from "./ui/ProfileScreen";
import { SettingsScreen } from "./ui/SettingsScreen";
import { TargetScreen } from "./ui/TargetScreen";
import { WeightScreen } from "./ui/WeightScreen";
import { WeeksScreen } from "./ui/WeeksScreen";
import { MANUAL_PATH, pageHelp } from "./ui/help";
import { hrefTo, tabParams, usePageChange, useRoute } from "./ui/hooks";

const TABS = [
  { path: "", label: "Start" },
  { path: "mahlzeiten", label: "Mahlzeiten" },
  { path: "aktivitaeten", label: "Aktivitäten" },
  { path: "gewicht", label: "Gewicht" },
  { path: "mehr", label: "Mehr" },
];

/** Unterseiten, die ihr Tab selbst zeigt, damit dort der gewählte Tag erhalten bleibt. */
const TAB_PAGES: Record<string, string> = { "mahlzeiten/getraenke": "Getränke verwalten", "mahlzeiten/barcode": "Barcode scannen", "mahlzeiten/foto": "Foto schätzen", "mahlzeiten/zutaten": "Mit Zutaten", "mahlzeiten/rezept": "Rezept einfügen", "aktivitaeten/typen": "Aktivitätstypen" };
/** Unterseiten von „Mehr“. */
const MORE = [
  { path: "mehr/profil", label: "Profil", render: (profile: Profile) => <ProfileScreen profile={profile} /> },
  { path: "mehr/zielmarke", label: "Zielmarke", render: (profile: Profile) => <TargetScreen profile={profile} /> },
  { path: "mehr/einstellungen", label: "Einstellungen", render: () => <SettingsScreen /> },
  { path: MANUAL_PATH, label: "Anleitung", render: () => <ManualScreen home={{ href: "#/mehr", label: "Mehr" }} /> },
];
const PAGES = [
  { path: "tagescheck", label: "Tagescheck", render: () => <DayCheckScreen /> },
  { path: "wochen", label: "Wochen", render: () => <WeeksScreen /> },
  ...MORE,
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
      <header>
        <div className="top">Kilocoach</div>
        {needRefresh && (
          <div className="banner" role="status">
            Eine neue Version ist da. <button onClick={() => void updateServiceWorker(true)}>Neu laden</button>
          </div>
        )}
        {persisted === false && (
          <div className="banner warn">
            Der Browser hat dauerhaften Speicher nicht zugesagt. Installiere die App und sichere regelmäßig (Mehr → Einstellungen).
          </div>
        )}
      </header>
      {profile === null && <Start />}
      {profile && <Home profile={profile} />}
    </div>
  );
}

/** Ohne Profil gibt es nur den Erststart und die Anleitung. */
function Start() {
  if (useRoute().path !== MANUAL_PATH) return <Onboarding />;
  return <main className="content"><ManualScreen home={{ href: "#/", label: "Erster Start" }} /></main>;
}

function Home({ profile }: { profile: Profile }) {
  const { path, params } = useRoute();
  const tab = TABS.find((t) => t.path === path.split("/")[0]) ?? TABS[0]!;
  const page = PAGES.find((p) => p.path === path);
  const tabPage = TAB_PAGES[path];
  const title = tabPage ?? page?.label ?? tab.label;
  const manual = path === MANUAL_PATH;
  const main = usePageChange(path, title);
  return (
    <>
      <main className="content" ref={main}>
        {(page || tabPage) && !manual && <a className="back" href={hrefTo(tab.path, tabPage ? tabParams(params) : {})}>‹ {tab.label}</a>}
        {/* Die Startseite nennt in der Überschrift die laufende Woche, die Anleitung das Kapitel. */}
        {(page || tab.path !== "") && !manual && (
          <WithHelp key={path} about={title} section={pageHelp(path, params.get("reiter"))}><h1>{title}</h1></WithHelp>
        )}
        {page ? page.render(profile) : <TabContent path={tab.path} profile={profile} subpage={tabPage && path.split("/")[1]} />}
      </main>
      <nav className="tabs" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <a key={t.path} href={`#/${t.path}`} aria-current={t === tab ? "page" : undefined}>{t.label}</a>
        ))}
      </nav>
    </>
  );
}

function TabContent({ path, profile, subpage }: { path: string; profile: Profile; subpage: string | undefined }) {
  switch (path) {
    case "mahlzeiten":
      return <MealsScreen page={subpage} />;
    case "aktivitaeten":
      return <ActivitiesScreen profile={profile} manageTypes={subpage === "typen"} />;
    case "gewicht":
      return <WeightScreen />;
    case "mehr":
      return <nav className="card menu" aria-label="Mehr">{MORE.map((p) => <a key={p.path} href={`#/${p.path}`}>{p.label}</a>)}</nav>;
    default:
      return <DashboardScreen profile={profile} />;
  }
}
