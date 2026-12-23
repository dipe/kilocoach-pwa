import { expect, it } from "vitest";
import manual from "virtual:manual";
import { findPlace, internalLinks } from "../src/domain/manual";
import { AI_HELP, DATA_HELP, PAGE_HELP } from "../src/ui/help";
import { parseManual, slug } from "./manual";

it("wandelt die genutzten Markdown-Teile um", () => {
  const md = [
    "# Titel", "Hallo [Readme](../README.md#x)", "", "## Inhaltsverzeichnis", "1. [weg](#weg)", "", "## 1. Eins & „Zwei“", "**Fett:** `code`", "zweite Zeile", "",
    "1. a", "   - innen", "2. b", "", "> Tipp", "", "| A | B |", "|---|---|", "| 1 | [zu](#12-über) |", "", "---", "### 1.2 Über", "Text",
  ].join("\n");
  const m = parseManual(md);
  expect(m.intro).toEqual([{ kind: "text", text: ["Hallo ", { href: expect.stringMatching(/^https:\/\/github\.com\/.+\/blob\/main\/README\.md#x$/), text: ["Readme"] }] }]);
  expect(m.chapters).toEqual([{
    id: "1-eins--zwei", title: "1. Eins & „Zwei“",
    blocks: [
      { kind: "text", text: [{ bold: ["Fett:"] }, " ", { code: "code" }, "\nzweite Zeile"] },
      { kind: "list", ordered: true, items: [{ text: ["a"], list: { kind: "list", ordered: false, items: [{ text: ["innen"] }] } }, { text: ["b"] }] },
      { kind: "quote", text: ["Tipp"] },
      { kind: "table", head: [["A"], ["B"]], rows: [[["1"], [{ href: "#12-über", text: ["zu"] }]]] },
    ],
    sections: [{ id: "12-über", title: "1.2 Über", blocks: [{ kind: "text", text: ["Text"] }] }],
  }]);
  expect(internalLinks(m)).toEqual(["12-über"]);
  expect(slug("6.4 „Foto schätzen“")).toBe("64-foto-schätzen");
});

it.each(["![Bild](x.png)", "<b>x</b>", "```\nx\n```", "*kursiv*", "#### Vier"])("bricht bei Unbekanntem ab: %s", (text) => {
  expect(() => parseManual(`# T\n## 1. K\n${text}`)).toThrow("nicht unterstütztes Markdown");
});

it("alle Verweise der Anleitung und alle „?“ der App führen zu einem Abschnitt", () => {
  expect(manual.chapters.length).toBeGreaterThanOrEqual(14);
  const links = [...internalLinks(manual), ...Object.values(PAGE_HELP), AI_HELP, DATA_HELP];
  expect(links.filter((id) => !findPlace(manual, id))).toEqual([]);
  const ids = manual.chapters.flatMap((c) => [c.id, ...c.sections.map((s) => s.id)]);
  expect(new Set(ids).size).toBe(ids.length);
});
