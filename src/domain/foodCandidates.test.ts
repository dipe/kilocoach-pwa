import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parseFoodTable } from "./food";
import { foodCandidates } from "./foodCandidates";

const foods = parseFoodTable(readFileSync("public/bls_4_0.tsv", "utf8"));
const names = (name: string, line = "") => foodCandidates(foods, [name], line).map((f) => f.name);

it.each([
  ["Paprika roh", "2 rote Paprikaschoten", "Gemüsepaprika rot, roh"],
  ["Couscous getrocknet", "100 g Couscous", "Couscous (Hartweizen) roh"],
  ["Staudensellerie roh", "3 Stangen Staudensellerie", "Bleichsellerie roh"],
  ["Schweinebauch roh", "2 kg Schweinebauch", "Schwein Bauch (wie gewachsen) roh"],
  ["Kichererbsen getrocknet", "250 g getrocknete Kichererbsen", "Kichererbse reif"],
  ["Hühnereiweiß roh", "1 Eiweiß", "Hühnerei Eiklar, roh"],
  ["Petersilie frisch", "1/2 Bund Petersilie", "Petersilienblatt roh"],
  ["Hühnerbrühe", "750 ml Hühnerbrühe", "Hühnerbrühe"],
  ["Wasser", "250 ml Eiswasser", "Trinkwasser"],
  ["Zucker", "75 g Zucker", "Zucker weiß (Raffinadezucker/Weißzucker)"],
  ["Butter", "1 EL Butter", "Butter mild gesäuert"],
  ["Senf", "1 TL grober Senf", "Senf mittelscharf"],
  ["Milch fettarm", "4 EL Milch (1,5% Fett)", "Milch fettarm, frisch, 1,5 % Fett, pasteurisiert"],
  ["Reis trocken", "250 g Reis", "Reis poliert, roh"],
  ["Joghurt", "150 g Joghurt", "Joghurt mild, mind. 3,5 % Fett"],
])("%s: %s", (name, line, expected) => expect(names(name, line)).toContain(expected));

it("keine fertigen Gerichte, keine Doppelten, begrenzte Zahl", () => {
  const found = foodCandidates(foods, ["Paprika roh", "Gemüsepaprika roh"], "2 rote Paprikaschoten");
  expect(found.some((f) => /^[XY]/.test(f.code))).toBe(false);
  expect(new Set(found).size).toBe(found.length);
  expect(found.length).toBeLessThanOrEqual(25);
  expect(foodCandidates(foods, [""], "")).toEqual([]);
  expect(foodCandidates([], ["Paprika"], "Paprika")).toEqual([]);
});
