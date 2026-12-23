// Bedienungsanleitung in der App: als Seite mit Inhaltsverzeichnis und Kapiteln, und als Fenster hinter dem „?“ einer Überschrift.
// Das Fenster lässt die Seite darunter unverändert, damit halb ausgefüllte Eingaben erhalten bleiben.

import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { type Block, type Inline, type Manual, type ManualSection, findPlace } from "../domain/manual";
import { Dialog } from "./Dialog";
import { MANUAL_PATH } from "./help";
import { enterSection, hrefTo, useRoute } from "./hooks";

/** Zeigt den Abschnitt `id`; ohne Angabe wechselt der Verweis die Seite. */
type Follow = (id: string) => void;

const LOAD_FAILED = <p className="error" role="alert">Die Anleitung konnte nicht geladen werden. Lade die App neu und versuche es noch einmal.</p>;

/** Lädt die Anleitung erst, wenn sie gebraucht wird. */
function useManual(): Manual | "failed" | null {
  const [manual, setManual] = useState<Manual | "failed" | null>(null);
  useEffect(() => {
    let active = true;
    import("virtual:manual").then((m) => active && setManual(m.default), () => active && setManual("failed"));
    return () => { active = false; };
  }, []);
  return manual;
}

/** `home` ist die Seite, zu der das Inhaltsverzeichnis zurückführt. */
export function ManualScreen({ home }: { home: { href: string; label: string } }) {
  const manual = useManual();
  const id = useRoute().params.get("abschnitt");
  const ready = manual !== null && manual !== "failed";
  const place = ready ? findPlace(manual, id) : null;
  const title = place?.chapter.title ?? "Anleitung";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (ready) enterSection(title, (place?.section && document.getElementById(place.section.id)) || heading.current);
  }, [ready, id]);

  const chapterLink = (offset: number, label: (title: string) => string) => {
    const chapter = ready && place && manual.chapters[place.index + offset];
    return chapter && <a className="button" href={hrefTo(MANUAL_PATH, { abschnitt: chapter.id })}>{label(chapter.title)}</a>;
  };
  return (
    <>
      <a className="back" href={place ? hrefTo(MANUAL_PATH) : home.href}>‹ {place ? "Anleitung" : home.label}</a>
      <h1 ref={heading}>{title}</h1>
      {manual === "failed" && LOAD_FAILED}
      {ready && !place && (
        <div className="manual">
          <nav className="card menu" aria-label="Inhaltsverzeichnis">
            {manual.chapters.map((c) => <a key={c.id} href={hrefTo(MANUAL_PATH, { abschnitt: c.id })}>{c.title}</a>)}
          </nav>
          <Blocks blocks={manual.intro} />
        </div>
      )}
      {place && (
        <article className="manual">
          <Blocks blocks={place.chapter.blocks} />
          {place.chapter.sections.map((s) => (
            <section key={s.id}>
              <h2 id={s.id}>{s.title}</h2>
              <Blocks blocks={s.blocks} />
            </section>
          ))}
          <nav className="pager" aria-label="Kapitel">{chapterLink(-1, (t) => `‹ ${t}`)}{chapterLink(1, (t) => `${t} ›`)}</nav>
        </article>
      )}
    </>
  );
}

/** Überschrift mit „?“, das den passenden Abschnitt öffnet. */
export function WithHelp({ about, section, children }: { about: string; section: string | undefined; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!section) return children;
  return (
    <div className="with-help">
      {children}
      <button type="button" className="icon help" aria-label={`Hilfe: ${about}`} onClick={() => setOpen(true)}><span aria-hidden="true">?</span></button>
      {open && <HelpDialog start={section} onClose={() => setOpen(false)} />}
    </div>
  );
}

function HelpDialog({ start, onClose }: { start: string; onClose: () => void }) {
  const manual = useManual();
  const [id, setId] = useState(start);
  const top = useRef<HTMLDivElement>(null);
  const place = manual && manual !== "failed" ? findPlace(manual, id) : null;
  const shown: ManualSection | undefined = place?.section ?? place?.chapter;
  useEffect(() => {
    // Sonst läge der Fokus auf dem ersten Verweis und das Fenster begänne mitten im Text.
    top.current?.focus({ preventScroll: true });
    top.current?.closest("dialog")?.scrollTo?.(0, 0);
  }, [shown]);
  return (
    <Dialog title={shown?.title ?? "Hilfe"} onClose={onClose}>
      <div className="manual" ref={top} tabIndex={-1}>
        {manual === "failed" && LOAD_FAILED}
        {shown && <Blocks blocks={shown.blocks} follow={setId} />}
        {place && !place.section && place.chapter.sections.map((s) => (
          <section key={s.id}><h3>{s.title}</h3><Blocks blocks={s.blocks} follow={setId} /></section>
        ))}
      </div>
      <div className="actions">
        {id !== start && <button type="button" className="first" onClick={() => setId(start)}>Zurück</button>}
        <button type="button" onClick={onClose}>Schließen</button>
      </div>
    </Dialog>
  );
}

function Blocks({ blocks, follow }: { blocks: Block[]; follow?: Follow }) {
  return blocks.map((block, i) => <BlockView key={i} block={block} follow={follow} />);
}

function BlockView({ block, follow }: { block: Block; follow: Follow | undefined }) {
  const text = (parts: Inline[]) => <Text parts={parts} follow={follow} />;
  switch (block.kind) {
    case "text": return <p>{text(block.text)}</p>;
    case "quote": return <blockquote>{text(block.text)}</blockquote>;
    case "list": {
      const items = block.items.map((item, i) => <li key={i}>{text(item.text)}{item.list && <BlockView block={item.list} follow={follow} />}</li>);
      return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    // Tabellen werden zur Liste, je Zeile ein Eintrag. So passen sie auf schmale Displays und zu großer Schrift.
    case "table": return (
      <ul className="card rows">
        {block.rows.map(([first, ...rest], i) => (
          <li key={i}>
            <strong>{text(first!)}</strong>
            {rest.map((cell, j) => <span key={j}>{rest.length > 1 && <span className="muted">{text(block.head[j + 1]!)}: </span>}{text(cell)}</span>)}
          </li>
        ))}
      </ul>
    );
  }
}

function Text({ parts, follow }: { parts: Inline[]; follow: Follow | undefined }): ReactNode {
  return parts.map((part, i) => {
    if (typeof part === "string") return part;
    if ("bold" in part) return <strong key={i}><Text parts={part.bold} follow={follow} /></strong>;
    if ("code" in part) return <code key={i}>{part.code}</code>;
    const label = <Text parts={part.text} follow={follow} />;
    if (!part.href.startsWith("#")) return <a key={i} href={part.href} target="_blank" rel="noreferrer">{label}</a>;
    const id = part.href.slice(1);
    const onClick = follow && ((e: MouseEvent) => { e.preventDefault(); follow(id); });
    return <a key={i} href={hrefTo(MANUAL_PATH, { abschnitt: id })} onClick={onClick}>{label}</a>;
  });
}
