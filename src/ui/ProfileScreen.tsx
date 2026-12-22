import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { db, loadSettings } from "../data/db";
import { updateProfile } from "../data/profile";
import { formatDate, formatKcal, formatKg, formatOneDecimal } from "../domain/format";
import type { Profile } from "../domain/model";
import { type ProfileField, type ProfileForm, evaluateProfileDataForm, profileOverview } from "../domain/profile";
import { ProfileFormFields } from "./ProfileFormFields";
import { useToday } from "./hooks";

export function ProfileScreen({ profile }: { profile: Profile }) {
  const today = useToday();
  const [editing, setEditing] = useState(false);
  const data = useLiveQuery(async () => ({ weights: await db.weights.toArray(), startDate: (await loadSettings())?.startDate ?? null }));
  if (!data) return null;
  const o = profileOverview(profile, data.weights, data.startDate, today);
  return (
    <>
      {o ? (
        <dl className="card values">
          <dt>Größe</dt><dd>{profile.heightCm} cm</dd>
          <dt>Geburtsjahr</dt><dd>{profile.birthYear} (Alter {o.age})</dd>
          <dt>Geschlecht</dt><dd>{profile.sex === "MALE" ? "männlich" : "weiblich"}</dd>
          <dt>Ist</dt><dd>{formatKg(o.currentKg)} (BMI {formatOneDecimal(o.currentBmi)})</dd>
          <dt>Trend</dt><dd>{formatKg(o.trendKg)}</dd>
          <dt>Grundumsatz (Berechnungsbasis, aus Trend)</dt><dd>{formatKcal(o.bmrKcal)}</dd>
          {o.start && <><dt>Startgewicht</dt><dd>{formatKg(o.start.kg)} (seit {formatDate(o.start.date)})</dd></>}
        </dl>
      ) : (
        <p className="card">Noch keine Gewichtsmessung vorhanden.</p>
      )}
      <button className="primary" onClick={() => setEditing(true)}>Bearbeiten</button>
      {editing && <EditDialog profile={profile} onClose={() => setEditing(false)} />}
    </>
  );
}

function EditDialog({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const today = useToday();
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<ProfileForm>({
    heightCm: String(profile.heightCm), birthYear: String(profile.birthYear), sex: profile.sex, weightKg: "",
  });
  const [touched, setTouched] = useState<ReadonlySet<ProfileField>>(new Set());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const { errors, input } = evaluateProfileDataForm(form, today);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!input || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      await updateProfile(input);
      onClose();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} aria-labelledby="edit-title" onClose={onClose}>
      <h2 id="edit-title">Profil bearbeiten</h2>
      <form onSubmit={(e) => void submit(e)}>
        <ProfileFormFields form={form} errors={errors} touched={touched} today={today} disabled={saving} showWeight={false}
          onChange={(field, next) => { setForm(next); setTouched(new Set(touched).add(field)); setFailed(false); }} />
        {failed && <p className="error" role="alert">Speichern fehlgeschlagen. Bitte noch einmal versuchen.</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit" disabled={!input || saving}>Speichern</button>
        </div>
      </form>
    </dialog>
  );
}
