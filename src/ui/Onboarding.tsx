import { type FormEvent, useState } from "react";
import { completeOnboarding } from "../data/profile";
import { EMPTY_PROFILE_FORM, type ProfileField, evaluateProfileForm } from "../domain/profile";
import { ProfileFormFields } from "./ProfileFormFields";
import { MANUAL_PATH } from "./help";
import { hrefTo, useToday } from "./hooks";

/** Nach dem Speichern wechselt App selbst zur Startseite, weil dann ein Profil existiert. */
export function Onboarding() {
  const today = useToday();
  const [form, setForm] = useState(EMPTY_PROFILE_FORM);
  const [touched, setTouched] = useState<ReadonlySet<ProfileField>>(new Set());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const { errors, input } = evaluateProfileForm(form, today);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!input || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      await completeOnboarding(input);
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <main className="content onboarding">
      <h1>Willkommen bei Kilocoach</h1>
      <p>Vier Angaben genügen. Daraus berechnet die App deinen Grundumsatz.</p>
      <p><a href={hrefTo(MANUAL_PATH)}>Was die App macht und wie sie funktioniert: zur Anleitung</a></p>
      <form onSubmit={(e) => void submit(e)}>
        <ProfileFormFields form={form} errors={errors} touched={touched} today={today} disabled={saving} showWeight
          onChange={(field, next) => { setForm(next); setTouched(new Set(touched).add(field)); setFailed(false); }} />
        {failed && <p className="error" role="alert">Speichern fehlgeschlagen. Bitte noch einmal versuchen.</p>}
        <button className="primary" type="submit" disabled={!input || saving}>Weiter</button>
      </form>
    </main>
  );
}
