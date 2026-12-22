// Gemeinsame Felder Name und kcal für „Manuell“, „Eintrag bearbeiten“, „Noch einmal“ und Gerichte.

import { type RefObject, useRef, useState } from "react";
import { type IntakeError, type IntakeErrors, MAX_KCAL_PER_ENTRY, MAX_NAME_LENGTH, MIN_KCAL_PER_ENTRY } from "../domain/intake";
import { TextField } from "./TextField";

export function nameErrorText(error: IntakeError | undefined, duplicate: string): string | undefined {
  if (error === undefined) return undefined;
  if (error === "REQUIRED") return "Bitte einen Namen eingeben";
  return error === "DUPLICATE" ? duplicate : `Höchstens ${MAX_NAME_LENGTH} Zeichen`;
}
function kcalErrorText(error: IntakeError | undefined): string | undefined {
  if (error === undefined) return undefined;
  if (error === "REQUIRED") return "Bitte kcal eingeben";
  return error === "INVALID" ? "Nur ganze Zahlen" : `Zwischen ${MIN_KCAL_PER_ENTRY} und ${MAX_KCAL_PER_ENTRY} kcal`;
}

export interface MealForm {
  name: string;
  kcalText: string;
  errors: IntakeErrors;
  setErrors: (errors: IntakeErrors) => void;
  set: (name: string, kcalText: string) => void;
}

/** `onEdit` läuft bei jeder Eingabe, z. B. um eine alte Meldung zu entfernen. */
export function useMealForm(initialName = "", initialKcal = "", onEdit?: () => void): MealForm {
  const [name, setName] = useState(initialName);
  const [kcalText, setKcalText] = useState(initialKcal);
  const [errors, setErrors] = useState<IntakeErrors>({});
  const set = (nextName: string, nextKcal: string) => {
    setErrors({ ...(nextName === name && errors.name && { name: errors.name }), ...(nextKcal === kcalText && errors.kcal && { kcal: errors.kcal }) });
    setName(nextName);
    setKcalText(nextKcal);
    onEdit?.();
  };
  return { name, kcalText, errors, setErrors, set };
}

export function MealFields({ form, nameRef }: { form: MealForm; nameRef?: RefObject<HTMLInputElement | null> }) {
  return (
    <>
      <TextField label="Name" value={form.name} enterKeyHint="next" {...(nameRef && { inputRef: nameRef })}
        error={nameErrorText(form.errors.name, "Dieses Gericht existiert bereits")} onChange={(t) => form.set(t, form.kcalText)} />
      <TextField label="kcal" value={form.kcalText} inputMode="numeric" enterKeyHint="done"
        error={kcalErrorText(form.errors.kcal)} onChange={(t) => form.set(form.name, t)} />
    </>
  );
}

/** Führt Schreibvorgänge einzeln aus (Doppeltipps zählen nicht) und merkt sich, ob der letzte gescheitert ist. */
export function useAction() {
  const busy = useRef(false);
  const [failed, setFailed] = useState(false);
  const run = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  };
  return { run, error: failed && <p className="error" role="alert">Das hat nicht geklappt. Bitte noch einmal versuchen.</p> };
}
