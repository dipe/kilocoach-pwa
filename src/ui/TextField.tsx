import { type InputHTMLAttributes, type Ref, useId } from "react";

interface TextFieldProps extends Pick<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode" | "enterKeyHint" | "disabled"> {
  label: string;
  value: string;
  error?: string | undefined;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (text: string) => void;
}

/** Beschriftetes Eingabefeld mit Fehlertext. */
export function TextField({ label, value, error, inputRef, onChange, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} ref={inputRef} type="text" autoComplete="off" value={value} aria-invalid={error !== undefined}
        aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => onChange(e.target.value)} {...input} />
      {error && <p id={`${id}-error`} className="error">{error}</p>}
    </div>
  );
}
