// Eingabefelder für Onboarding und „Profil bearbeiten“. Fehler erscheinen erst an berührten Feldern.

import {
  type ProfileError, type ProfileErrors, type ProfileField, type ProfileForm, ProfileLimits as L, birthYearRange,
} from "../domain/profile";
import { type LogicalDate, yearOf } from "../domain/time";
import { WEIGHT_MAX_KG, WEIGHT_MIN_KG } from "../domain/weight";
import { NumberField } from "./NumberField";

function errorText(field: ProfileField, error: ProfileError, today: LogicalDate): string {
  if (error === "REQUIRED") return "Pflichtfeld";
  if (error === "INVALID") return field === "weightKg" ? "Bitte eine Zahl eingeben, z. B. 80,5" : "Bitte eine ganze Zahl eingeben";
  if (field === "heightCm") return `Größe zwischen ${L.HEIGHT_MIN_CM} und ${L.HEIGHT_MAX_CM} cm`;
  if (field === "weightKg") return `Gewicht zwischen ${WEIGHT_MIN_KG} und ${WEIGHT_MAX_KG} kg`;
  const years = birthYearRange(yearOf(today));
  return `Geburtsjahr zwischen ${years.min} und ${years.max}`;
}

interface Props {
  form: ProfileForm;
  errors: ProfileErrors;
  touched: ReadonlySet<ProfileField>;
  today: LogicalDate;
  disabled: boolean;
  showWeight: boolean;
  onChange: (field: ProfileField, form: ProfileForm) => void;
}

export function ProfileFormFields({ form, errors, touched, today, disabled, showWeight, onChange }: Props) {
  const number = (field: "heightCm" | "birthYear" | "weightKg", label: string) => {
    const error = touched.has(field) ? errors[field] : undefined;
    return (
      <NumberField label={label} value={form[field]} decimal={field === "weightKg"} disabled={disabled}
        error={error && errorText(field, error, today)} onChange={(text) => onChange(field, { ...form, [field]: text })} />
    );
  };
  return (
    <>
      {number("heightCm", "Größe (cm)")}
      {number("birthYear", "Geburtsjahr")}
      <fieldset className="field" disabled={disabled}>
        <legend>Geschlecht</legend>
        <div className="chips">
          {([["MALE", "männlich"], ["FEMALE", "weiblich"]] as const).map(([sex, label]) => (
            <label key={sex} className="chip">
              <input type="radio" name="sex" checked={form.sex === sex} onChange={() => onChange("sex", { ...form, sex })} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {showWeight && number("weightKg", "Gewicht (kg)")}
    </>
  );
}
