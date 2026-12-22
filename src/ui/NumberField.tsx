import { useId } from "react";

interface NumberFieldProps { label: string; value: string; decimal: boolean; disabled: boolean; error: string | undefined; onChange: (text: string) => void }

export function NumberField({ label, value, decimal, disabled, error, onChange }: NumberFieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" inputMode={decimal ? "decimal" : "numeric"} autoComplete="off" value={value} disabled={disabled}
        aria-invalid={error !== undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => onChange(e.target.value)} />
      {error && <p id={`${id}-error`} className="error">{error}</p>}
    </div>
  );
}
