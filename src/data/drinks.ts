// Getränke eines Tages und Getränkeverwaltung (D-78, D-101), portiert aus SaveDrinks, DrinksViewModel und DrinkTypeListViewModel.

import {
  type DrinkAmount, type DrinkTypeErrors, type DrinkTypeInput, type Validated,
  addLiters, addTap, drinkAmount, drinkKcal, drinksOf, normalizeTaps, validateDrinkType,
} from "../domain/intake";
import type { DrinkType } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import { type KilocoachDb, db } from "./db";

interface Context { database?: KilocoachDb; now?: number }

const dayDrinks = async (database: KilocoachDb, date: LogicalDate, typeId: string) =>
  drinksOf(await database.intake.where("logicalDate").equals(date).sortBy("timestamp"), typeId);

/**
 * Setzt Menge und Zähler eines Getränks: höchstens ein Eintrag je Tag, 0 l löscht ihn. Die kcal gelten mit dem Wert von jetzt,
 * spätere Änderungen am Getränk berühren den Eintrag nicht. Ein gelöschtes Getränk lässt sich nur noch auf 0 setzen.
 */
export async function setDrink(date: LogicalDate, typeId: string, { liters, taps }: DrinkAmount, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  const at = new Date(now).toISOString();
  await database.transaction("rw", database.intake, database.drinkTypes, async () => {
    const [keep, ...extra] = await dayDrinks(database, date, typeId);
    if (liters <= 0) {
      await database.intake.bulkDelete([keep, ...extra].flatMap((e) => (e ? [e.id] : [])));
      return;
    }
    const type = await database.drinkTypes.get(typeId);
    if (!type) return;
    await database.intake.bulkDelete(extra.map((e) => e.id));
    const counted = normalizeTaps(taps);
    await database.intake.put({
      id: keep?.id ?? crypto.randomUUID(), updatedAt: at, logicalDate: date, timestamp: keep?.timestamp ?? at,
      name: type.name, kcal: drinkKcal(liters, type.kcalPerLiter), source: "DRINK", dishId: null, drinkTypeId: typeId, liters,
      composition: null, drinkTaps: Object.keys(counted).length > 0 ? counted : null,
    });
  });
}

/**
 * Mengen-Knopf (`ml`) oder „Zurücksetzen“ (`null`). Liefert den Stand davor für „Rückgängig“,
 * oder null, wenn sich nichts geändert hat (10 l erreicht).
 */
export async function changeDrink(date: LogicalDate, typeId: string, ml: number | null, context: Context = {}): Promise<DrinkAmount | null> {
  const { database = db } = context;
  return database.transaction("rw", database.intake, database.drinkTypes, async () => {
    const before = drinkAmount(await dayDrinks(database, date, typeId));
    if (ml === null) {
      await setDrink(date, typeId, { liters: 0, taps: {} }, context);
      return before;
    }
    const liters = addLiters(before.liters, ml);
    if (liters <= before.liters || !(await database.drinkTypes.get(typeId))) return null;
    await setDrink(date, typeId, { liters, taps: addTap(before.taps, ml) }, context);
    return before;
  });
}

export interface DrinkTypeForm { name: string; kcalText: string; amountsMl: ReadonlySet<number>; favorite: boolean }

/** Legt ein Getränk an oder ändert es (`id`); schreibt nichts, wenn die Eingabe Fehler hat. */
export async function saveDrinkType(
  form: DrinkTypeForm, id?: string, { database = db, now = Date.now() }: Context = {},
): Promise<Validated<DrinkTypeInput, DrinkTypeErrors>> {
  return database.transaction("rw", database.drinkTypes, async () => {
    const result = validateDrinkType(form.name, form.kcalText, form.amountsMl, await database.drinkTypes.toArray(), id);
    if (result.input) {
      await database.drinkTypes.put({
        id: id ?? crypto.randomUUID(), updatedAt: new Date(now).toISOString(), ...result.input, favorite: form.favorite,
      });
    }
    return result;
  });
}

export async function setDrinkTypeFavorite(type: DrinkType, favorite: boolean, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  await database.drinkTypes.where("id").equals(type.id).modify({ favorite, updatedAt: new Date(now).toISOString() });
}

/** Bereits erfasste Einträge behalten Name und kcal. */
export async function deleteDrinkType(id: string, { database = db }: Context = {}): Promise<void> {
  await database.drinkTypes.delete(id);
}
