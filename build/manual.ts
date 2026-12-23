// Vite-Plugin: wandelt docs/BEDIENUNGSANLEITUNG.md beim Bauen in das Modul `virtual:manual` um. Es kennt nur die Markdown-Teile, die
// die Anleitung nutzt. Alles andere bricht den Build ab, statt in der App falsch zu erscheinen.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import type { Block, Inline, Manual, ManualSection } from "../src/domain/manual";

const FILE = fileURLToPath(new URL("../docs/BEDIENUNGSANLEITUNG.md", import.meta.url));
/** Verweise auf andere Dateien führen zu GitHub. In GitHub Actions steht das eigene Repository in der Umgebung. */
const FILES_URL = `https://github.com/${process.env.GITHUB_REPOSITORY ?? "dipe/kilocoach-pwa"}/blob/main/docs/`;
const CONTENTS = "Inhaltsverzeichnis";

/** Anker wie bei GitHub: klein, ohne Satzzeichen, Leerzeichen als Bindestrich. */
export const slug = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

function inline(text: string): Inline[] {
  const parts: Inline[] = [];
  let rest = text;
  while (rest) {
    const m = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest);
    const plain = m ? rest.slice(0, m.index) : rest;
    if (/[*`<\\]|\]\(/.test(plain) || (m?.[4] && plain.endsWith("!"))) throw new Error(`Anleitung: nicht unterstütztes Markdown in „${plain}“`);
    if (plain) parts.push(plain);
    if (!m) break;
    if (m[1]) parts.push({ bold: inline(m[1]) });
    else if (m[2]) parts.push({ code: m[2] });
    else parts.push({ href: m[4]!.startsWith("#") ? m[4]! : new URL(m[4]!, FILES_URL).href, text: inline(m[3]!) });
    rest = rest.slice(m.index + m[0].length);
  }
  return parts;
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
const ITEM = /^( *)(-|\d+\.) (.*)$/;

function blocksOf(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  const takeWhile = (test: (line: string) => boolean) => {
    const from = i;
    while (i < lines.length && test(lines[i]!)) i++;
    return lines.slice(from, i);
  };
  const list = (indent: number): Block => {
    const block = { kind: "list" as const, ordered: !ITEM.exec(lines[i]!)![2]!.startsWith("-"), items: [] as { text: Inline[]; list?: Block }[] };
    for (let m; i < lines.length && (m = ITEM.exec(lines[i]!)); ) {
      const depth = m[1]!.length;
      if (depth < indent) break;
      if (depth > indent) block.items.at(-1)!.list = list(depth);
      else {
        block.items.push({ text: inline(m[3]!) });
        i++;
      }
    }
    return block;
  };
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim() || line === "---") i++;
    else if (ITEM.test(line)) blocks.push(list(ITEM.exec(line)![1]!.length));
    else if (line.startsWith("|")) {
      const [head, , ...rows] = takeWhile((l) => l.startsWith("|"));
      blocks.push({ kind: "table", head: cells(head!), rows: rows.map(cells) });
    } else if (line.startsWith(">")) blocks.push({ kind: "quote", text: inline(takeWhile((l) => l.startsWith(">")).map((l) => l.slice(1).trim()).join("\n")) });
    else if (/^(#|```| {4}|\t)/.test(line)) throw new Error(`Anleitung: nicht unterstütztes Markdown in „${line}“`);
    else blocks.push({ kind: "text", text: inline(takeWhile((l) => !!l.trim() && !/^[|>]/.test(l) && !ITEM.test(l)).join("\n")) });
  }
  return blocks;
}

export function parseManual(markdown: string): Manual {
  const manual: Manual = { intro: [], chapters: [] };
  // Je Überschrift ein Teil; der erste Teil beginnt mit dem Titel des Dokuments.
  for (const part of markdown.split(/^(?=#{1,3} )/m).filter((p) => p.trim())) {
    const [first, ...lines] = part.split(/\r?\n/);
    const m = /^(#{1,3}) (.+)$/.exec(first!);
    if (!m) throw new Error("Anleitung: Text vor der ersten Überschrift");
    const [level, title] = [m[1]!.length, m[2]!.trim()];
    // Das Inhaltsverzeichnis baut die App selbst.
    if (level === 2 && title === CONTENTS) continue;
    const section: ManualSection = { id: slug(title), title, blocks: blocksOf(lines) };
    if (level === 1) manual.intro = section.blocks;
    else if (level === 2) manual.chapters.push({ ...section, sections: [] });
    else manual.chapters.at(-1)!.sections.push(section);
  }
  return manual;
}

export function manualPlugin(): Plugin {
  const id = "virtual:manual";
  return {
    name: "manual",
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(source) {
      if (source !== `\0${id}`) return;
      this.addWatchFile(FILE);
      return `export default ${JSON.stringify(parseManual(readFileSync(FILE, "utf8")))}`;
    },
  };
}
