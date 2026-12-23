// Aufbau der Bedienungsanleitung in der App. build/manual.ts erzeugt sie beim Bauen aus docs/BEDIENUNGSANLEITUNG.md.

/** Text einer Zeile: einfache Zeichenkette, fett oder Verweis. `#…` zeigt auf einen Abschnitt der Anleitung, alles andere ins Netz. */
export type Inline = string | { bold: Inline[] } | { code: string } | { href: string; text: Inline[] };

export type Block =
  | { kind: "text" | "quote"; text: Inline[] }
  | { kind: "list"; ordered: boolean; items: { text: Inline[]; list?: Block }[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] };

export interface ManualSection { id: string; title: string; blocks: Block[] }
export interface ManualChapter extends ManualSection { sections: ManualSection[] }
export interface Manual { intro: Block[]; chapters: ManualChapter[] }

export interface ManualPlace { index: number; chapter: ManualChapter; section: ManualSection | null }

/** Kapitel und gegebenenfalls Unterabschnitt zu einem Anker wie `64-foto-schätzen`; null, wenn es ihn nicht gibt. */
export function findPlace({ chapters }: Manual, id: string | null): ManualPlace | null {
  for (const [index, chapter] of chapters.entries()) {
    if (chapter.id === id) return { index, chapter, section: null };
    const section = chapter.sections.find((s) => s.id === id);
    if (section) return { index, chapter, section };
  }
  return null;
}

/** Alle Verweise innerhalb der Anleitung, ohne `#`. */
export function internalLinks({ intro, chapters }: Manual): string[] {
  const found: string[] = [];
  const inline = (parts: Inline[]) => parts.forEach((p) => {
    if (typeof p === "string") return;
    if ("bold" in p) inline(p.bold);
    if ("href" in p && p.href.startsWith("#")) found.push(p.href.slice(1));
  });
  const block = (b: Block) => {
    if (b.kind === "list") b.items.forEach((i) => { inline(i.text); if (i.list) block(i.list); });
    else if (b.kind === "table") [b.head, ...b.rows].forEach((row) => row.forEach(inline));
    else inline(b.text);
  };
  [intro, ...chapters.flatMap((c) => [c.blocks, ...c.sections.map((s) => s.blocks)])].forEach((blocks) => blocks.forEach(block));
  return found;
}
