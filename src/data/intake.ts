// Mahlzeiten und Gerichte speichern, portiert aus AddManualIntake, RepeatIntake, AddDishToDay (core-domain) und SaveDish (feature-intake).

import { type IntakeErrors, type IntakeInput, type Validated, dishOriginOf, validateIntake } from "../domain/intake";
import type { Dish, DishOrigin, IntakeEntry, MealComposition } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import { type KilocoachDb, db } from "./db";

interface Context { database?: KilocoachDb; now?: number }

/** Gespeichert werden nur änderbare Zusammensetzungen mit Zutaten. */
const storable = (c: MealComposition | null | undefined) => (c?.editable && c.components.length > 0 ? c : null);

function checked(name: string, kcal: number): IntakeInput {
  const { input } = validateIntake(name, String(kcal));
  if (!input) throw new RangeError("Ungültige Eingabe");
  return input;
}

/** Trägt eine Mahlzeit für `date` ein; der Zeitstempel ist immer der Zeitpunkt der Eingabe. */
export async function addManualIntake(date: LogicalDate, name: string, kcal: number, { source = "MANUAL", composition, database = db, now = Date.now() }: Context & { source?: "MANUAL" | "BARCODE" | "PHOTO_AI"; composition?: MealComposition } = {}): Promise<IntakeEntry> {
  const at = new Date(now).toISOString();
  const entry: IntakeEntry = {
    id: crypto.randomUUID(), updatedAt: at, logicalDate: date, timestamp: at, ...checked(name, kcal), source,
    dishId: null, drinkTypeId: null, liters: null, composition: storable(composition), drinkTaps: null,
  };
  await database.intake.add(entry);
  return entry;
}

/** Ändert nur Name, kcal und, falls angegeben, die Zutaten; Tag, Zeitpunkt und Quelle bleiben. */
export async function editIntake(
  id: string, name: string, kcal: number, { composition, database = db, now = Date.now() }: Context & { composition?: MealComposition } = {},
): Promise<void> {
  const changes = { ...checked(name, kcal), ...(composition && { composition }), updatedAt: new Date(now).toISOString() };
  if ((await database.intake.where("id").equals(id).modify(changes)) === 0) throw new RangeError("Eintrag nicht gefunden");
}

/** „Noch einmal“ (D-113): Kopie mit neuer Id und aktueller Zeit am selben Tag, auf Wunsch mit geänderten Zutaten; das Original bleibt. */
export async function repeatIntake(
  source: IntakeEntry, name: string, kcal: number, { composition: changed, database = db, now = Date.now() }: Context & { composition?: MealComposition } = {},
): Promise<IntakeEntry> {
  const at = new Date(now).toISOString();
  const composition = source.source === "DRINK" ? null : storable(changed ?? source.composition);
  const entry: IntakeEntry = { ...source, ...checked(name, kcal), id: crypto.randomUUID(), updatedAt: at, timestamp: at, composition };
  await database.intake.add(entry);
  return entry;
}

export async function deleteIntake(id: string, { database = db }: Context = {}): Promise<void> {
  await database.intake.delete(id);
}

export async function restoreIntake(entry: IntakeEntry, { database = db }: Context = {}): Promise<void> {
  await database.intake.put(entry);
}

/** Trägt ein Gericht als Kopie für `date` ein; spätere Änderungen am Gericht berühren den Eintrag nicht. */
export async function addDishToDay(dishId: string, date: LogicalDate, { database = db, now = Date.now() }: Context = {}): Promise<IntakeEntry> {
  const at = new Date(now).toISOString();
  return database.transaction("rw", database.dishes, database.intake, async () => {
    const dish = await database.dishes.get(dishId);
    if (!dish) throw new RangeError("Gericht nicht gefunden");
    const entry: IntakeEntry = {
      id: crypto.randomUUID(), updatedAt: at, logicalDate: date, timestamp: at, name: dish.name, kcal: dish.kcal, source: "DISH",
      dishId, drinkTypeId: null, liters: null, composition: dish.composition ?? null, drinkTaps: null,
    };
    await database.intake.add(entry);
    await database.dishes.put({ ...dish, lastUsedAt: at, updatedAt: at });
    return entry;
  });
}

interface DishOptions {
  /** Gericht, das geändert wird; ohne entsteht ein neues, das gleich Favorit ist. */
  id?: string;
  /** Eintrag, aus dem das neue Gericht entsteht: liefert Herkunft und Zutaten. */
  from?: IntakeEntry;
  /** Herkunft ohne Eintrag, z. B. direkt aus der Produktkarte. */
  origin?: DishOrigin;
  /** Neue Zutaten; ohne Angabe behält ein geändertes Gericht seine. */
  composition?: MealComposition;
  /** Überschreibt ein gleichnamiges Gericht: kcal und Zutaten; Id, Name, Herkunft und letzte Nutzung bleiben. */
  replace?: boolean;
}

/** Legt ein Gericht an oder ändert Name und kcal; schreibt nichts, wenn die Eingabe Fehler hat (auch bei doppeltem Namen). */
export async function saveDish(
  name: string, kcalText: string, { id, from, origin = "MANUAL", composition, replace = false }: DishOptions = {}, { database = db, now = Date.now() }: Context = {},
): Promise<Validated<IntakeInput, IntakeErrors>> {
  const updatedAt = new Date(now).toISOString();
  return database.transaction("rw", database.dishes, async () => {
    const all = await database.dishes.toArray();
    const key = name.trim().toLowerCase();
    const same = replace ? all.find((d) => d.name.trim().toLowerCase() === key) : undefined;
    const result = validateIntake(name, kcalText, all, same?.id ?? id);
    if (!result.input) return result;
    if (same) {
      await database.dishes.put({ ...same, kcal: result.input.kcal, composition: storable(composition), updatedAt });
      return result;
    }
    if (id === undefined) {
      await database.dishes.add({
        id: crypto.randomUUID(), updatedAt, ...result.input, lastUsedAt: null, composition: storable(composition ?? from?.composition),
        origin: from ? dishOriginOf(from.source) : origin, favorite: true,
      });
    } else if ((await database.dishes.where("id").equals(id).modify({ ...result.input, ...(composition && { composition: storable(composition) }), updatedAt })) === 0) {
      throw new RangeError("Gericht nicht gefunden");
    }
    return result;
  });
}

export async function setDishFavorite(dish: Dish, favorite: boolean, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  await database.dishes.where("id").equals(dish.id).modify({ favorite, updatedAt: new Date(now).toISOString() });
}

/** Bereits erfasste Einträge bleiben erhalten. */
export async function deleteDish(id: string, { database = db }: Context = {}): Promise<void> {
  await database.dishes.delete(id);
}
